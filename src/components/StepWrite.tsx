"use client";

import type { Interpretation } from "@/lib/types";
import { Alert, Button, Card, PhotoPicker, Spinner, StepTitle } from "./ui";

export type InputMode = "type" | "photo";

export type InterpretState =
  | { status: "idle" }
  | { status: "loading"; forNote: string }
  | { status: "done"; forNote: string; result: Interpretation }
  | { status: "error"; forNote: string; message: string };

export function StepWrite({
  mode,
  onModeChange,
  note,
  onNoteChange,
  photo,
  onPhoto,
  transcribing,
  transcribeProblem,
  onTranscribe,
  unclear,
  interpretation,
  onInterpret,
  onConfirm,
}: {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  note: string;
  onNoteChange: (note: string) => void;
  photo: string | null;
  onPhoto: (file: File) => void;
  transcribing: boolean;
  transcribeProblem: string | null;
  onTranscribe: () => void;
  /** Words the handwriting reader was unsure of. */
  unclear: string[];
  interpretation: InterpretState;
  onInterpret: () => void;
  onConfirm: () => void;
}) {
  const trimmed = note.trim();
  const current = interpretation.status !== "idle" && interpretation.forNote === trimmed;

  return (
    <Card>
      <StepTitle hint="अख़बार में पढ़ी खबर अपने शब्दों में लिखें, या कागज़ पर लिखी खबर की फ़ोटो लें।">खबर लिखें</StepTitle>

      <div role="tablist" aria-label="खबर कैसे देंगे" className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-stone-100 p-1.5">
        {(
          [
            ["type", "✍️ टाइप करें"],
            ["photo", "📷 लिखी खबर की फ़ोटो"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => onModeChange(value)}
            className={`min-h-12 rounded-xl px-3 font-semibold ${mode === value ? "bg-white shadow ring-1 ring-stone-300" : "text-stone-600"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "photo" && (
        <div className="mb-5 space-y-4">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
            <img src={photo} alt="आपकी लिखी खबर की फ़ोटो" className="max-h-[50vh] w-full rounded-xl object-contain ring-1 ring-stone-300" />
          ) : (
            <p className="rounded-xl border-2 border-dashed border-stone-300 p-6 text-center text-stone-600">
              कागज़ सीधा रखें, अच्छी रोशनी में पूरा पन्ना फ़ोटो में आए।
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <PhotoPicker label={photo ? "📷 दोबारा फ़ोटो लें" : "📷 कैमरा खोलें"} camera onFile={onPhoto} variant={photo ? "secondary" : "primary"} />
            <PhotoPicker label="🖼️ गैलरी से चुनें" onFile={onPhoto} />
          </div>
          {transcribeProblem && (
            <Alert tone="warning" title="लिखावट पढ़ी नहीं जा सकी">
              <p>{transcribeProblem}</p>
              <p className="mt-2">दोबारा साफ़ फ़ोटो लें, या खबर खुद टाइप करें।</p>
            </Alert>
          )}
          {transcribing ? (
            <Spinner label="लिखावट पढ़ी जा रही है…" />
          ) : (
            <Button className="w-full" variant={trimmed ? "secondary" : "primary"} disabled={!photo} onClick={onTranscribe}>
              लिखावट पढ़ें
            </Button>
          )}
        </div>
      )}

      {(mode === "type" || trimmed) && (
        <label className="block">
          <span className="mb-2 block font-semibold">{mode === "photo" ? "फ़ोटो से पढ़ी गई खबर (सुधार सकते हैं)" : "आपकी खबर"}</span>
          <textarea
            value={note}
            onChange={(event) => onNoteChange(event.target.value)}
            rows={7}
            placeholder="जैसे: आज हिंदुस्तान में पढ़ा कि…"
            className="w-full rounded-xl border-2 border-stone-300 p-3 leading-relaxed focus:border-orange-600 focus:outline-none"
          />
        </label>
      )}

      {mode === "photo" && (unclear.length > 0 || note.includes("[अस्पष्ट]")) && (
        <div className="mt-3">
          <Alert tone="warning" title="इन्हें ज़रूर जांचें">
            <ul className="list-disc ps-5">
              {note.includes("[अस्पष्ट]") && <li>[अस्पष्ट] की जगह सही शब्द लिखें।</li>}
              {unclear.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}

      {trimmed && (
        <div className="mt-5">
          {current && interpretation.status === "loading" ? (
            <Spinner label="AI आपकी खबर समझ रहा है…" />
          ) : current && interpretation.status === "done" ? (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-sky-300 bg-sky-50 p-4">
                <p className="font-semibold">AI ने यह समझा:</p>
                <p className="mt-1 text-lg leading-relaxed">{interpretation.result.summary}</p>
                {interpretation.result.facts.length > 0 && (
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                    {interpretation.result.facts.map((fact, index) => (
                      <div key={`${index}-${fact.label}`} className="contents">
                        <dt className="font-semibold text-stone-700">{fact.label}:</dt>
                        <dd>{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
              {interpretation.result.unclear.length > 0 && (
                <Alert tone="warning" title="ये बातें साफ़ नहीं हैं — हो सके तो ऊपर खबर में लिख दें">
                  <ul className="list-disc ps-5">
                    {interpretation.result.unclear.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </Alert>
              )}
              <p className="text-stone-600">गलत समझा? ऊपर खबर सुधारें और फिर से समझाएं।</p>
              <Button className="w-full" onClick={onConfirm}>
                ✅ हां, यही खबर है — आगे बढ़ें →
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {current && interpretation.status === "error" && <Alert tone="error">{interpretation.message}</Alert>}
              <Button className="w-full" onClick={onInterpret}>
                {interpretation.status === "done" ? "खबर बदली है — फिर से समझें →" : "AI से समझवाएं →"}
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
