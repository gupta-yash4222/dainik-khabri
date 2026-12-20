"use client";

import { useState } from "react";
import { DEFAULT_TONE } from "@/lib/default-tone";
import { Button } from "./ui";

export function ToneSettings({
  tone,
  onSave,
  onClose,
}: {
  tone: string;
  onSave: (tone: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(tone);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="tone-title" className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 p-3 sm:items-center">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <h2 id="tone-title" className="text-2xl font-bold">
          लिखने का अंदाज़
        </h2>
        <p className="mt-1 text-stone-600">
          पोस्ट किस तरह लिखी जाए, यह यहां बताएं। यह हर पोस्ट के लिए याद रहेगा। तथ्य नहीं बदले जाएंगे।
        </p>
        <textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={9}
          className="mt-4 w-full rounded-xl border-2 border-stone-300 p-3 leading-relaxed focus:border-orange-600 focus:outline-none"
        />
        <Button variant="link" onClick={() => setValue(DEFAULT_TONE)}>
          डिफ़ॉल्ट अंदाज़ वापस लाएं
        </Button>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" onClick={onClose}>
            रद्द करें
          </Button>
          <Button onClick={() => onSave(value)}>सेव करें</Button>
        </div>
      </div>
    </div>
  );
}
