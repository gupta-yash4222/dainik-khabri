"use client";

import { useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { printLabel } from "@/lib/citation";
import { photoToDataUrl, renderClipping } from "@/lib/client/image";
import type { PrintDetails } from "@/lib/types";
import { Alert, Button, PhotoPicker, Spinner } from "./ui";

const ASPECTS = [
  { label: "लंबी", value: 2 / 3 },
  { label: "चौकोर", value: 1 },
  { label: "चौड़ी", value: 3 / 2 },
  { label: "बहुत चौड़ी", value: 2 },
] as const;

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="block w-full accent-orange-700"
      />
    </label>
  );
}

export function ClippingEditor({
  details,
  onDetailsChange,
  onAccept,
}: {
  details: PrintDetails;
  onDetailsChange: (details: PrintDetails) => void;
  onAccept: (clipping: string) => void;
}) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [turns, setTurns] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [aspect, setAspect] = useState<number>(ASPECTS[0].value);
  const [area, setArea] = useState<Area | null>(null);
  const [brightness, setBrightness] = useState(1.05);
  const [contrast, setContrast] = useState(1.2);
  const [grayscale, setGrayscale] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choosePhoto(file: File) {
    setError(null);
    setPreview(null);
    try {
      setPhoto(await photoToDataUrl(file, 2400));
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setTurns(0);
      setTilt(0);
    } catch {
      setError("यह फ़ोटो खुल नहीं सकी। दूसरी फ़ोटो चुनें।");
    }
  }

  const rotation = turns * 90 + tilt;

  async function makePreview() {
    if (!photo || !area) return;
    setBusy(true);
    setError(null);
    try {
      setPreview(await renderClipping(photo, area, rotation, { brightness, contrast, grayscale }, printLabel(details)));
    } catch {
      setError("क्लिपिंग नहीं बन सकी। फिर कोशिश करें।");
    } finally {
      setBusy(false);
    }
  }

  const detailFields = (
    <fieldset className="grid gap-3 sm:grid-cols-3">
      <legend className="mb-2 font-semibold">अख़बार की जानकारी (जो पता हो वही भरें)</legend>
      <label className="block">
        <span className="text-sm">संस्करण / शहर</span>
        <input
          value={details.edition}
          onChange={(event) => onDetailsChange({ ...details, edition: event.target.value })}
          placeholder="जैसे: Lucknow"
          className="mt-1 w-full rounded-xl border-2 border-stone-300 p-2.5 focus:border-orange-600 focus:outline-none"
        />
      </label>
      <label className="block">
        <span className="text-sm">तारीख</span>
        <input
          type="date"
          value={details.date}
          onChange={(event) => onDetailsChange({ ...details, date: event.target.value })}
          className="mt-1 w-full rounded-xl border-2 border-stone-300 p-2.5 focus:border-orange-600 focus:outline-none"
        />
      </label>
      <label className="block">
        <span className="text-sm">पृष्ठ संख्या</span>
        <input
          inputMode="numeric"
          value={details.page}
          onChange={(event) => onDetailsChange({ ...details, page: event.target.value })}
          placeholder="जैसे: 5"
          className="mt-1 w-full rounded-xl border-2 border-stone-300 p-2.5 focus:border-orange-600 focus:outline-none"
        />
      </label>
    </fieldset>
  );

  if (!photo) {
    return (
      <div className="space-y-4">
        <Alert tone="info" title="अख़बार में छपी खबर की फ़ोटो लें">
          अपने नोट की नहीं, <strong>अख़बार के उस हिस्से</strong> की फ़ोटो लें जहां यह खबर छपी है। फ़ोटो सीधी और साफ़ हो।
        </Alert>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid gap-2 sm:grid-cols-2">
          <PhotoPicker label="📷 अख़बार की फ़ोटो लें" camera onFile={choosePhoto} variant="primary" />
          <PhotoPicker label="🖼️ गैलरी से चुनें" onFile={choosePhoto} />
        </div>
      </div>
    );
  }

  if (preview) {
    return (
      <div className="space-y-4">
        <p className="font-semibold">क्लिपिंग ऐसी दिखेगी:</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
        <img src={preview} alt="तैयार क्लिपिंग" className="max-h-[65vh] w-full rounded-xl object-contain ring-1 ring-stone-300" />
        <p className="text-sm text-stone-600">खबर साफ़ पढ़ी जा रही है? नहीं तो फिर से काटें या दूसरी फ़ोटो लें।</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <Button onClick={() => onAccept(preview)}>✅ यही स्रोत लगाएं</Button>
          <Button variant="secondary" onClick={() => setPreview(null)}>
            ✂️ फिर से काटें
          </Button>
          <PhotoPicker label="📷 दूसरी फ़ोटो" camera onFile={choosePhoto} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-stone-700">खबर वाले हिस्से को फ्रेम में लाएं: खींचें, ज़ूम करें और ज़रूरत हो तो सीधा करें।</p>
      <div className="relative h-[55vh] min-h-72 overflow-hidden rounded-xl bg-stone-900">
        <Cropper
          image={photo}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          aspect={aspect}
          minZoom={0.5}
          maxZoom={5}
          restrictPosition={false}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(_, pixels) => setArea(pixels)}
          style={{ mediaStyle: { filter: `brightness(${brightness}) contrast(${contrast}) grayscale(${grayscale ? 1 : 0})` } }}
        />
      </div>

      <div role="radiogroup" aria-label="फ्रेम का आकार" className="flex flex-wrap gap-2">
        {ASPECTS.map((option) => (
          <button
            key={option.label}
            type="button"
            role="radio"
            aria-checked={aspect === option.value}
            onClick={() => setAspect(option.value)}
            className={`min-h-11 rounded-full border-2 px-4 font-semibold ${
              aspect === option.value ? "border-orange-700 bg-orange-50 text-orange-900" : "border-stone-300 bg-white"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="🔍 ज़ूम" value={zoom} min={0.5} max={5} step={0.05} onChange={setZoom} />
        <Slider label={`↻ सीधा करें (${tilt}°)`} value={tilt} min={-45} max={45} step={1} onChange={setTilt} />
        <Slider label="☀️ रोशनी" value={brightness} min={0.6} max={1.6} step={0.05} onChange={setBrightness} />
        <Slider label="◐ कंट्रास्ट" value={contrast} min={0.6} max={2} step={0.05} onChange={setContrast} />
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <Button variant="link" onClick={() => setTurns((t) => (t + 1) % 4)}>
          ↻ 90° घुमाएं
        </Button>
        <label className="inline-flex items-center gap-2 font-semibold">
          <input type="checkbox" checked={grayscale} onChange={(event) => setGrayscale(event.target.checked)} className="h-5 w-5 accent-orange-700" />
          ब्लैक एंड व्हाइट
        </label>
      </div>

      {detailFields}

      {error && <Alert tone="error">{error}</Alert>}
      {busy ? (
        <Spinner label="क्लिपिंग बन रही है…" />
      ) : (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <Button disabled={!area} onClick={makePreview}>
            क्लिपिंग तैयार करें →
          </Button>
          <PhotoPicker label="📷 दूसरी फ़ोटो" camera onFile={choosePhoto} />
        </div>
      )}
    </div>
  );
}
