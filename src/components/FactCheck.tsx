"use client";

import type { ClaimStatus, VerifyResult } from "@/lib/types";
import { Alert, Button, Spinner } from "./ui";

export type CheckState =
  | { status: "idle" }
  | { status: "loading"; key: string }
  | { status: "done"; key: string; result: VerifyResult }
  | { status: "error"; key: string; message: string };

const AGAINST: Record<VerifyResult["against"], string> = {
  newspaper: "अख़बार की खबर",
  "newspaper+online": "अख़बार और लाइव हिंदुस्तान के लेख",
};

const CLAIM: Record<ClaimStatus, { icon: string; label: string; className: string }> = {
  contradicted: { icon: "✗", label: "मेल नहीं खाता", className: "text-red-800" },
  missing: { icon: "?", label: "स्रोत में नहीं मिला", className: "text-amber-800" },
  supported: { icon: "✓", label: "सही", className: "text-emerald-800" },
  opinion: { icon: "💬", label: "आपकी राय", className: "text-stone-600" },
};

const ORDER: ClaimStatus[] = ["contradicted", "missing", "supported", "opinion"];

/** True when the check finished for exactly this post and source. */
export function isCurrent(check: CheckState, key: string): check is Extract<CheckState, { status: "done" }> {
  return check.status === "done" && check.key === key;
}

export function FactCheck({
  check,
  currentKey,
  onRun,
  onApplySuggestion,
}: {
  check: CheckState;
  currentKey: string;
  onRun: () => void;
  onApplySuggestion: (text: string) => void;
}) {
  if (check.status === "loading" && check.key === currentKey) {
    return <Spinner label="हर तथ्य की जांच हो रही है…" />;
  }
  if (check.status === "idle" || check.key !== currentKey) {
    return (
      <Alert tone="warning" title={check.status === "idle" ? "तथ्यों की जांच नहीं हुई है" : "पोस्ट या स्रोत बदला है — फिर से जांचें"}>
        <Button className="mt-2" onClick={onRun}>
          🔍 तथ्य जांचें
        </Button>
      </Alert>
    );
  }
  if (check.status === "error") {
    return (
      <Alert tone="error" title="तथ्यों की जांच नहीं हो सकी">
        <p>{check.message}</p>
        <Button className="mt-2" onClick={onRun}>
          फिर से जांचें
        </Button>
      </Alert>
    );
  }
  if (check.status !== "done") return null;

  const { result } = check;
  const against = AGAINST[result.against];
  const claims = [...result.claims].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const tone = result.verdict === "pass" ? "success" : result.verdict === "fail" ? "error" : "warning";
  const title =
    result.verdict === "pass"
      ? `✓ हर तथ्य ${against} से मेल खाता है`
      : result.verdict === "fail"
        ? `✗ कुछ बातें ${against} से मेल नहीं खातीं — ऐसे पोस्ट न करें`
        : `कुछ बातें ${against} में पक्की नहीं मिलीं — जांच लें`;

  return (
    <Alert tone={tone} title={title}>
      {claims.length > 0 && (
        <ul className="mt-2 space-y-1">
          {claims.map((claim, index) => {
            const style = CLAIM[claim.status];
            return (
              <li key={`${index}-${claim.claim}`} className="flex gap-2">
                <span aria-hidden className={`font-bold ${style.className}`}>
                  {style.icon}
                </span>
                <span>
                  <span className="font-semibold">{claim.claim}</span>
                  <span className={`ms-1 text-sm ${style.className}`}>({style.label})</span>
                  {claim.status !== "supported" && claim.explanation && (
                    <span className="block text-sm text-stone-700">{claim.explanation}</span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {result.unsupportedNumbers.length > 0 && (
        <p className="mt-2">
          ये अंक {against} में नहीं मिले: <span className="font-semibold">{result.unsupportedNumbers.join(", ")}</span>
        </p>
      )}
      {result.suggestion && (
        <div className="mt-3 rounded-xl bg-white/70 p-3 ring-1 ring-stone-300">
          <p className="text-sm font-semibold">सुझाया गया सही रूप:</p>
          <p className="mt-1 whitespace-pre-wrap">{result.suggestion}</p>
          <Button variant="secondary" className="mt-2" onClick={() => onApplySuggestion(result.suggestion!)}>
            यह सुधार लगाएं
          </Button>
        </div>
      )}
      <p className="mt-2 text-sm text-stone-600">AI से जांच पूरी तरह भरोसेमंद नहीं होती। ज़रूरी बातें खुद भी देख लें।</p>
    </Alert>
  );
}
