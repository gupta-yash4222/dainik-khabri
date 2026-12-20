"use client";

import { useState } from "react";
import type { FindSourceResult, PrintDetails, SelectedSource, SourceCandidate } from "@/lib/types";
import { ClippingEditor } from "./ClippingEditor";
import { Alert, Button, Card, Spinner, StepTitle } from "./ui";

export type SearchState =
  | { status: "idle" }
  | { status: "loading"; forNote: string }
  | { status: "done"; forNote: string; result: FindSourceResult }
  | { status: "error"; forNote: string; message: string };

const MATCH_BADGE: Record<SourceCandidate["match"], { label: string; className: string }> = {
  same: { label: "✓ यही खबर लगती है", className: "bg-emerald-100 text-emerald-900" },
  related: { label: "शायद यही खबर", className: "bg-amber-100 text-amber-900" },
  unchecked: { label: "मिलान की जांच नहीं हुई", className: "bg-stone-200 text-stone-800" },
};

export function formatPublished(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("hi-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

function CandidateCard({ candidate, onSelect }: { candidate: SourceCandidate; onSelect: () => void }) {
  const badge = MATCH_BADGE[candidate.match];
  const published = formatPublished(candidate.publishedAt);
  return (
    <li className="rounded-2xl border-2 border-stone-200 p-4">
      <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${badge.className}`}>{badge.label}</span>
      <h3 className="mt-2 text-lg font-bold leading-snug">{candidate.title}</h3>
      {published && <p className="text-sm text-stone-600">प्रकाशित: {published}</p>}
      <p className="mt-2 text-stone-800">{candidate.reason}</p>
      {candidate.discrepancies.length > 0 && (
        <div className="mt-3">
          <Alert tone="error" title="नोट और लेख में अंतर:">
            <ul className="list-disc ps-5">
              {candidate.discrepancies.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm">लेख खोलकर देखें। ज़रूरत हो तो पीछे जाकर नोट ठीक करें।</p>
          </Alert>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <a
          href={candidate.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center rounded-xl border-2 border-stone-300 px-4 font-semibold hover:border-stone-500"
        >
          लेख खोलें ↗
        </a>
        <Button onClick={onSelect}>यही स्रोत लगाएं</Button>
      </div>
    </li>
  );
}

export function StepSource({
  search,
  onRetrySearch,
  source,
  onSelectWeb,
  onSelectPrint,
  onRemoveSource,
  printDetails,
  onPrintDetailsChange,
  printMode,
  onPrintModeChange,
  onBack,
  onNext,
}: {
  search: SearchState;
  onRetrySearch: () => void;
  source: SelectedSource | null;
  onSelectWeb: (candidate: SourceCandidate) => void;
  onSelectPrint: (clipping: string) => void;
  onRemoveSource: () => void;
  printDetails: PrintDetails;
  onPrintDetailsChange: (details: PrintDetails) => void;
  printMode: boolean;
  onPrintModeChange: (on: boolean) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [changing, setChanging] = useState(false);
  const candidates = search.status === "done" && search.result.status === "found" ? search.result.candidates : [];

  const navigation = (
    <div className="mt-6 grid gap-2 sm:grid-cols-[auto_1fr]">
      <Button variant="secondary" onClick={onBack}>
        ← ड्राफ़्ट
      </Button>
      <Button variant={source ? "primary" : "secondary"} onClick={onNext}>
        {source ? "आगे: पोस्ट देखें →" : "बिना स्रोत के आगे बढ़ें →"}
      </Button>
    </div>
  );

  if (source && !changing) {
    return (
      <Card>
        <StepTitle>स्रोत जुड़ गया ✓</StepTitle>
        {source.kind === "web" ? (
          <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4">
            <p className="text-sm font-semibold text-emerald-900">दैनिक जागरण वेबसाइट</p>
            <p className="mt-1 text-lg font-bold">{source.title}</p>
            <a href={source.url} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-orange-800 underline">
              {source.url}
            </a>
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
          <img src={source.clipping} alt="अख़बार की क्लिपिंग" className="max-h-[50vh] w-full rounded-xl object-contain ring-1 ring-stone-300" />
        )}
        <div className="mt-4 flex flex-wrap gap-x-5">
          <Button variant="link" onClick={() => setChanging(true)}>
            स्रोत बदलें
          </Button>
          <Button variant="link" onClick={onRemoveSource}>
            स्रोत हटाएं
          </Button>
        </div>
        {navigation}
      </Card>
    );
  }

  const select = (action: () => void) => {
    action();
    setChanging(false);
  };

  return (
    <Card>
      <StepTitle hint="दैनिक जागरण की वेबसाइट पर यही खबर खोजी जा रही है, ताकि पाठक स्रोत देख सकें।">स्रोत जोड़ें</StepTitle>

      {printMode ? (
        <>
          <ClippingEditor
            details={printDetails}
            onDetailsChange={onPrintDetailsChange}
            onAccept={(clipping) => select(() => onSelectPrint(clipping))}
          />
          {candidates.length > 0 && (
            <Button variant="link" className="mt-4" onClick={() => onPrintModeChange(false)}>
              ← वेबसाइट पर मिले लेख फिर से देखें
            </Button>
          )}
        </>
      ) : search.status === "loading" ? (
        <Spinner label="दैनिक जागरण की वेबसाइट पर खबर खोजी जा रही है…" />
      ) : search.status === "error" ? (
        <Alert tone="error" title="अभी खोज नहीं हो पा रही है">
          <p>{search.message} आपका ड्राफ़्ट सुरक्षित है।</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={onRetrySearch}>फिर से खोजें</Button>
            <Button variant="secondary" onClick={() => onPrintModeChange(true)}>
              📰 अख़बार की फ़ोटो से स्रोत जोड़ें
            </Button>
          </div>
        </Alert>
      ) : search.status === "done" && search.result.status === "none" ? (
        <div className="space-y-4">
          <Alert tone="warning" title="वेबसाइट पर यह खबर नहीं मिली">
            दैनिक जागरण की वेबसाइट पर इससे मिलता लेख नहीं मिला। अख़बार में छपी खबर की फ़ोटो को स्रोत बना सकते हैं।
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onPrintModeChange(true)}>📰 अख़बार की फ़ोटो लें</Button>
            <Button variant="secondary" onClick={onRetrySearch}>
              फिर से खोजें
            </Button>
          </div>
        </div>
      ) : candidates.length > 0 ? (
        <div className="space-y-4">
          <p className="text-stone-700">ये लेख मिले। लेख खोलकर देखें कि यही खबर है, फिर चुनें।</p>
          <ul className="space-y-3">
            {candidates.map((candidate) => (
              <CandidateCard key={candidate.url} candidate={candidate} onSelect={() => select(() => onSelectWeb(candidate))} />
            ))}
          </ul>
          <Button variant="secondary" className="w-full" onClick={() => onPrintModeChange(true)}>
            इनमें से कोई नहीं — अख़बार की फ़ोटो लगाएं
          </Button>
        </div>
      ) : (
        <Button onClick={onRetrySearch}>दैनिक जागरण पर खोजें</Button>
      )}

      {changing && (
        <Button variant="link" className="mt-4" onClick={() => setChanging(false)}>
          रद्द करें, पुराना स्रोत रखें
        </Button>
      )}
      {navigation}
    </Card>
  );
}
