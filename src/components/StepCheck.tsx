"use client";

import { Alert, Button, Card, StepTitle } from "./ui";

export function StepCheck({
  note,
  onNoteChange,
  photo,
  unclear,
  onBack,
  onConfirm,
}: {
  note: string;
  onNoteChange: (note: string) => void;
  photo: string | null;
  unclear: string[];
  onBack: () => void;
  onConfirm: () => void;
}) {
  return (
    <Card>
      <StepTitle hint="नाम, तारीख, जगह और संख्याएं ध्यान से जांचें। यहां जो लिखा होगा, आगे वही इस्तेमाल होगा।">
        नोट जांचें
      </StepTitle>

      <div className={photo ? "grid gap-4 md:grid-cols-2" : ""}>
        {photo && (
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
            <img src={photo} alt="आपके नोट की फ़ोटो" className="max-h-[50vh] w-full rounded-xl object-contain ring-1 ring-stone-300" />
            <figcaption className="mt-1 text-sm text-stone-600">आपकी फ़ोटो</figcaption>
          </figure>
        )}
        <label className="block">
          <span className="mb-2 block font-semibold">{photo ? "फ़ोटो से पढ़ा गया टेक्स्ट (सुधार सकते हैं)" : "आपका नोट"}</span>
          <textarea
            value={note}
            onChange={(event) => onNoteChange(event.target.value)}
            rows={10}
            className="w-full rounded-xl border-2 border-stone-300 p-3 leading-relaxed focus:border-orange-600 focus:outline-none"
          />
        </label>
      </div>

      {(unclear.length > 0 || note.includes("[अस्पष्ट]")) && (
        <div className="mt-4">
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

      <div className="mt-5 grid gap-2 sm:grid-cols-[auto_1fr]">
        <Button variant="secondary" onClick={onBack}>
          ← वापस
        </Button>
        <Button disabled={!note.trim()} onClick={onConfirm}>
          हां, नोट सही है →
        </Button>
      </div>
    </Card>
  );
}
