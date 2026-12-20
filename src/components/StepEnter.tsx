"use client";

import { useState } from "react";
import { Alert, Button, Card, PhotoPicker, Spinner, StepTitle } from "./ui";

export type InputMode = "type" | "photo";

export function StepEnter({
  mode,
  onModeChange,
  note,
  onNoteChange,
  onNext,
  photo,
  onPhoto,
  transcribing,
  transcribeProblem,
  onTranscribe,
}: {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  note: string;
  onNoteChange: (note: string) => void;
  onNext: () => void;
  photo: string | null;
  onPhoto: (file: File) => void;
  transcribing: boolean;
  transcribeProblem: string | null;
  onTranscribe: () => void;
}) {
  const [touched, setTouched] = useState(false);

  return (
    <Card>
      <StepTitle hint="अख़बार में पढ़ी किसी रोचक खबर के बारे में अपना नोट लिखें, या कागज़ पर लिखे नोट की फ़ोटो लें।">
        खबर लिखें
      </StepTitle>

      <div role="tablist" aria-label="नोट कैसे देंगे" className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-stone-100 p-1.5">
        {(
          [
            ["type", "✍️ टाइप करें"],
            ["photo", "📷 लिखे नोट की फ़ोटो"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => onModeChange(value)}
            className={`min-h-12 rounded-xl px-3 font-semibold ${
              mode === value ? "bg-white shadow ring-1 ring-stone-300" : "text-stone-600"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "type" ? (
        <div className="space-y-4">
          <label className="block">
            <span className="mb-2 block font-semibold">आपका नोट</span>
            <textarea
              value={note}
              onChange={(event) => onNoteChange(event.target.value)}
              onBlur={() => setTouched(true)}
              rows={8}
              placeholder="जैसे: आज जागरण में पढ़ा कि…"
              className="w-full rounded-xl border-2 border-stone-300 p-3 leading-relaxed focus:border-orange-600 focus:outline-none"
            />
          </label>
          {touched && !note.trim() && <p className="text-red-800">कृपया पहले नोट लिखें।</p>}
          <Button className="w-full" disabled={!note.trim()} onClick={onNext}>
            आगे बढ़ें →
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
            <img src={photo} alt="आपके नोट की फ़ोटो" className="max-h-[60vh] w-full rounded-xl object-contain ring-1 ring-stone-300" />
          ) : (
            <p className="rounded-xl border-2 border-dashed border-stone-300 p-6 text-center text-stone-600">
              नोट वाला कागज़ सीधा रखें, अच्छी रोशनी में पूरा पन्ना फ़ोटो में आए।
            </p>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            <PhotoPicker label={photo ? "📷 दोबारा फ़ोटो लें" : "📷 कैमरा खोलें"} camera onFile={onPhoto} variant={photo ? "secondary" : "primary"} />
            <PhotoPicker label="🖼️ गैलरी से चुनें" onFile={onPhoto} />
          </div>

          {transcribeProblem && (
            <Alert tone="warning" title="लिखावट पढ़ी नहीं जा सकी">
              <p>{transcribeProblem}</p>
              <p className="mt-2">दोबारा साफ़ फ़ोटो लें, या नोट खुद टाइप करें।</p>
              <Button variant="link" onClick={() => onModeChange("type")}>
                नोट टाइप करें
              </Button>
            </Alert>
          )}

          {transcribing ? (
            <Spinner label="लिखावट पढ़ी जा रही है…" />
          ) : (
            <Button className="w-full" disabled={!photo} onClick={onTranscribe}>
              लिखावट पढ़ें →
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
