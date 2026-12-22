"use client";

import { useState } from "react";
import { DEFAULT_TONE } from "@/lib/default-tone";
import { EDITIONS } from "@/lib/editions";
import { Button } from "./ui";

export function Settings({
  tone,
  city,
  onSave,
  onClose,
}: {
  tone: string;
  city: string;
  onSave: (settings: { tone: string; city: string }) => void;
  onClose: () => void;
}) {
  const [toneValue, setToneValue] = useState(tone);
  const [cityValue, setCityValue] = useState(city);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="settings-title" className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 p-3 sm:items-center">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <h2 id="settings-title" className="text-2xl font-bold">
          सेटिंग
        </h2>

        <label className="mt-4 block">
          <span className="block font-semibold">आपका हिंदुस्तान संस्करण</span>
          <span className="block text-sm text-stone-600">खबर इसी संस्करण के ई-पेपर में खोजी जाएगी।</span>
          <select
            value={cityValue}
            onChange={(event) => setCityValue(event.target.value)}
            className="mt-2 min-h-12 w-full rounded-xl border-2 border-stone-300 bg-white px-3 focus:border-orange-600 focus:outline-none"
          >
            {EDITIONS.map((edition) => (
              <option key={edition.slug} value={edition.slug}>
                {edition.name}
              </option>
            ))}
          </select>
        </label>

        <label className="mt-5 block">
          <span className="block font-semibold">सुझाई गई पोस्ट का अंदाज़</span>
          <span className="block text-sm text-stone-600">
            यह सिर्फ़ &ldquo;बेहतर पोस्ट&rdquo; वाले सुझाव पर लागू होता है। आपकी लिखी खबर में सिर्फ़ व्याकरण सुधरता है।
          </span>
          <textarea
            value={toneValue}
            onChange={(event) => setToneValue(event.target.value)}
            rows={7}
            className="mt-2 w-full rounded-xl border-2 border-stone-300 p-3 leading-relaxed focus:border-orange-600 focus:outline-none"
          />
        </label>
        <Button variant="link" onClick={() => setToneValue(DEFAULT_TONE)}>
          डिफ़ॉल्ट अंदाज़ वापस लाएं
        </Button>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button variant="secondary" onClick={onClose}>
            रद्द करें
          </Button>
          <Button onClick={() => onSave({ tone: toneValue, city: cityValue })}>सेव करें</Button>
        </div>
      </div>
    </div>
  );
}
