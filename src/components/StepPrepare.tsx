"use client";

import { useState, type ReactNode } from "react";
import { Alert, Button, Card, Spinner, StepTitle } from "./ui";

export type DraftStatus = { state: "idle" | "loading" | "ready" } | { state: "error"; message: string };

export function StepPrepare({
  confirmedNote,
  draft,
  onDraftChange,
  flags,
  status,
  previousDraft,
  onRestorePrevious,
  onRegenerate,
  onUseNoteAsDraft,
  onOpenTone,
  factCheck,
  searchLabel,
  onBack,
  onNext,
}: {
  confirmedNote: string;
  draft: string;
  onDraftChange: (draft: string) => void;
  flags: string[];
  status: DraftStatus;
  previousDraft: string | null;
  onRestorePrevious: () => void;
  onRegenerate: () => void;
  onUseNoteAsDraft: () => void;
  onOpenTone: () => void;
  /** Result of checking the draft against her note. */
  factCheck: ReactNode;
  searchLabel: string;
  onBack: () => void;
  onNext: () => void;
}) {
  const [showNote, setShowNote] = useState(false);
  const loading = status.state === "loading";

  return (
    <Card>
      <StepTitle hint="AI ने आपके नोट को सुधारकर पोस्ट तैयार की है। इसमें कोई नई बात नहीं जोड़ी जानी चाहिए। ज़रूरत हो तो बदल दें।">
        पोस्ट तैयार करें
      </StepTitle>

      {loading && !draft && <Spinner label="पोस्ट लिखी जा रही है…" />}

      {status.state === "error" && (
        <div className="mb-4">
          <Alert tone="error" title="पोस्ट नहीं लिखी जा सकी">
            <p>{status.message}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={onRegenerate}>फिर कोशिश करें</Button>
              {!draft && (
                <Button variant="secondary" onClick={onUseNoteAsDraft}>
                  अपना नोट ही इस्तेमाल करें
                </Button>
              )}
            </div>
          </Alert>
        </div>
      )}

      {(draft || (!loading && status.state !== "error")) && (
        <label className="block">
          <span className="mb-2 block font-semibold">पोस्ट का ड्राफ़्ट</span>
          <textarea
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            rows={7}
            disabled={loading}
            className="w-full rounded-xl border-2 border-stone-300 p-3 leading-relaxed focus:border-orange-600 focus:outline-none disabled:bg-stone-100"
          />
        </label>
      )}

      {loading && draft && <Spinner label="नया ड्राफ़्ट लिखा जा रहा है…" />}

      {flags.length > 0 && !loading && (
        <div className="mt-4">
          <Alert tone="warning" title="इन बातों को जांच लें">
            <ul className="list-disc ps-5">
              {flags.map((flag) => (
                <li key={flag}>{flag}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}

      {factCheck && <div className="mt-4">{factCheck}</div>}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button variant="link" disabled={loading} onClick={onRegenerate}>
          🔄 नया ड्राफ़्ट बनाएं
        </Button>
        {previousDraft && !loading && (
          <Button variant="link" onClick={onRestorePrevious}>
            ↩️ पिछला ड्राफ़्ट वापस लाएं
          </Button>
        )}
        <Button variant="link" onClick={onOpenTone}>
          🎨 लिखने का अंदाज़
        </Button>
        <Button variant="link" aria-expanded={showNote} onClick={() => setShowNote((v) => !v)}>
          📝 {showNote ? "मूल नोट छिपाएं" : "मूल नोट देखें"}
        </Button>
      </div>

      {showNote && (
        <blockquote className="mt-3 whitespace-pre-wrap rounded-xl bg-stone-100 p-4 text-stone-800">{confirmedNote}</blockquote>
      )}

      <p className="mt-4 text-sm text-stone-600">{searchLabel}</p>

      <div className="mt-5 grid gap-2 sm:grid-cols-[auto_1fr]">
        <Button variant="secondary" onClick={onBack}>
          ← नोट बदलें
        </Button>
        <Button disabled={!draft.trim() || loading} onClick={onNext}>
          आगे: स्रोत जोड़ें →
        </Button>
      </div>
    </Card>
  );
}
