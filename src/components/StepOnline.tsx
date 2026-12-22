"use client";

import type { ReactNode } from "react";
import { epaperImageSrc } from "@/lib/client/api";
import { printLabel } from "@/lib/citation";
import type { FindOnlineResult, MatchLevel, NewspaperStory, OnlineCandidate, SelectedSource } from "@/lib/types";
import { Alert, Button, Card, Spinner, StepTitle } from "./ui";

export type OnlineState =
  | { status: "idle" }
  | { status: "loading"; forKey: string }
  | { status: "done"; forKey: string; result: FindOnlineResult }
  | { status: "error"; forKey: string; message: string };

const MATCH_LABEL: Record<MatchLevel, { text: string; className: string }> = {
  same: { text: "वही खबर", className: "bg-emerald-100 text-emerald-900" },
  related: { text: "मिलती-जुलती, पक्का नहीं", className: "bg-amber-100 text-amber-900" },
  unchecked: { text: "जांच नहीं हो सकी", className: "bg-stone-200 text-stone-800" },
};

export function formatPublished(value: string | null): string {
  if (!value) return "प्रकाशन समय पता नहीं";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("hi-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(date);
}

function CandidateCard({
  candidate,
  selected,
  note,
  onSelect,
}: {
  candidate: OnlineCandidate;
  selected: boolean;
  note: string | null;
  onSelect: () => void;
}) {
  const label = MATCH_LABEL[candidate.match];
  return (
    <li className={`rounded-2xl border-2 p-4 ${selected ? "border-emerald-500 bg-emerald-50" : "border-stone-200"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${label.className}`}>{label.text}</span>
        {note && <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-sm font-semibold text-sky-900">{note}</span>}
      </div>
      <p className="mt-2 text-lg font-semibold leading-snug">{candidate.title}</p>
      <p className="text-sm text-stone-600">🕒 {formatPublished(candidate.publishedAt)}</p>
      <p className="mt-1 text-stone-700">{candidate.reason}</p>
      {candidate.discrepancies.length > 0 && (
        <ul className="mt-1 list-disc ps-5 text-sm text-red-800">
          {candidate.discrepancies.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      <a href={candidate.url} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm text-orange-800 underline">
        लेख खोलें ↗
      </a>
      {selected ? (
        <p className="mt-2 font-semibold text-emerald-800">✓ स्रोत के रूप में चुना गया</p>
      ) : (
        <Button className="mt-3 w-full" variant="secondary" onClick={onSelect}>
          इसे स्रोत बनाएं
        </Button>
      )}
    </li>
  );
}

export function StepOnline({
  story,
  search,
  source,
  onSelectWeb,
  onUsePrint,
  onRetry,
  onBack,
  onNext,
}: {
  story: NewspaperStory;
  search: OnlineState;
  source: SelectedSource | null;
  onSelectWeb: (candidate: OnlineCandidate) => void;
  onUsePrint: () => void;
  onRetry: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const result = search.status === "done" ? search.result : null;
  const selectedUrl = source?.kind === "web" ? source.url : null;
  const printSelected = source?.kind === "print";

  const printOption = (
    <div className={`rounded-2xl border-2 p-4 ${printSelected ? "border-emerald-500 bg-emerald-50" : "border-stone-200"}`}>
      <p className="font-semibold">सिर्फ़ अख़बार की कटिंग</p>
      <p className="text-sm text-stone-600">{printLabel(story)} — पोस्ट के साथ कटिंग की फ़ोटो लगेगी, कोई लिंक नहीं।</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- proxied e-paper image or local data URL */}
      <img src={epaperImageSrc(story.imageUrl)} alt="अख़बार की कटिंग" className="mt-2 max-h-48 rounded-lg ring-1 ring-stone-300" />
      {printSelected ? (
        <p className="mt-2 font-semibold text-emerald-800">✓ स्रोत के रूप में चुनी गई</p>
      ) : (
        <Button className="mt-3 w-full" variant="secondary" onClick={onUsePrint}>
          कटिंग को ही स्रोत बनाएं
        </Button>
      )}
    </div>
  );

  let body: ReactNode = null;
  if (search.status === "loading" || search.status === "idle") {
    body = <Spinner label="livehindustan.com पर यही खबर खोजी जा रही है…" />;
  } else if (search.status === "error") {
    body = (
      <div className="space-y-3">
        <Alert tone="error" title="ऑनलाइन खोज नहीं हो सकी">
          <p>{search.message}</p>
          <Button className="mt-2" onClick={onRetry}>
            फिर से खोजें
          </Button>
        </Alert>
        {printOption}
      </div>
    );
  } else if (result?.status === "none") {
    body = (
      <div className="space-y-3">
        <Alert tone="info" title="livehindustan.com पर यह खबर नहीं मिली">
          इसलिए अख़बार की कटिंग ही स्रोत होगी।
        </Alert>
        {printOption}
      </div>
    );
  } else if (result?.status === "found") {
    const tied = result.tied;
    const hasSame = result.candidates.some((candidate) => candidate.match === "same");
    const noteFor = (candidate: OnlineCandidate): string | null => {
      if (candidate.url === result.pick) return "सबसे नया";
      if (tied.includes(candidate.url)) return "एक ही समय पर छपा";
      return null;
    };
    body = (
      <div className="space-y-4">
        {tied.length > 1 ? (
          <Alert tone="warning" title="ये लेख एक ही समय पर छपे हैं — इनमें से एक चुनें">
            सबसे नया लेख अपने-आप नहीं चुना जा सका। दोनों खोलकर देखें और जो सही लगे उसे स्रोत बनाएं।
          </Alert>
        ) : result.pick ? (
          result.pick === selectedUrl && (
            <Alert tone="success" title="✓ सबसे नया मिलता लेख स्रोत के रूप में चुना गया">
              चाहें तो नीचे से दूसरा लेख, या सिर्फ़ अख़बार की कटिंग चुन सकते हैं।
            </Alert>
          )
        ) : (
          !hasSame && (
            <Alert tone="warning" title="पक्का मेल खाता लेख नहीं मिला">
              ये लेख मिलते-जुलते हैं, पर वही खबर हैं यह पक्का नहीं। खोलकर जांचें, नहीं तो अख़बार की कटिंग को स्रोत बनाएं।
            </Alert>
          )
        )}
        <ul className="space-y-3">
          {result.candidates.map((candidate) => (
            <CandidateCard
              key={candidate.url}
              candidate={candidate}
              selected={candidate.url === selectedUrl}
              note={noteFor(candidate)}
              onSelect={() => onSelectWeb(candidate)}
            />
          ))}
        </ul>
        {printOption}
      </div>
    );
  }

  return (
    <Card>
      <StepTitle hint="livehindustan.com पर यही खबर खोजी जाती है, ताकि पोस्ट में उसका लिंक दिया जा सके। सबसे नया लेख पहले चुना जाता है।">
        ऑनलाइन स्रोत
      </StepTitle>
      <p className="mb-4 rounded-xl bg-stone-50 p-3 text-stone-700">
        अख़बार की खबर: <span className="font-semibold">{story.headline || story.kicker || "आपकी कटिंग"}</span>
      </p>
      {body}
      <div className="mt-6 grid gap-2 sm:grid-cols-[auto_1fr]">
        <Button variant="secondary" onClick={onBack}>
          ← अख़बार
        </Button>
        <Button disabled={!source} onClick={onNext}>
          आगे: जांच और पोस्ट →
        </Button>
      </div>
    </Card>
  );
}
