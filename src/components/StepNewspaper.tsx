"use client";

import { useState } from "react";
import { epaperImageSrc } from "@/lib/client/api";
import { EDITIONS, shiftDate, todayInIndia } from "@/lib/editions";
import { formatPrintDate, printLabel } from "@/lib/citation";
import type { MatchStoryResult, NewspaperStory } from "@/lib/types";
import { ClippingEditor } from "./ClippingEditor";
import { Alert, Button, Card, PhotoPicker, Spinner, StepTitle } from "./ui";

export type MatchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; result: MatchStoryResult; city: string; date: string }
  | { status: "error"; message: string };

function StoryCard({
  story,
  label,
  selected,
  onSelect,
}: {
  story: NewspaperStory;
  label: string | null;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <li className={`rounded-2xl border-2 p-3 ${selected ? "border-emerald-500 bg-emerald-50" : "border-stone-200"}`}>
      {label && <p className="mb-2 text-sm font-semibold text-emerald-800">{label}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element -- proxied e-paper image */}
      <img
        src={epaperImageSrc(story.imageUrl)}
        alt={`ई-पेपर की कटिंग: ${story.headline}`}
        loading="lazy"
        className="max-h-80 w-full rounded-lg bg-stone-100 object-contain ring-1 ring-stone-300"
      />
      <p className="mt-2 text-lg font-semibold leading-snug">{story.headline || story.kicker}</p>
      {story.headline && story.kicker && <p className="text-stone-700">{story.kicker}</p>}
      <p className="mt-1 text-sm text-stone-600">{printLabel(story)}</p>
      {!selected ? (
        <Button className="mt-3 w-full" variant="secondary" onClick={onSelect}>
          हां, यही खबर है
        </Button>
      ) : (
        <p className="mt-2 font-semibold text-emerald-800">✓ चुनी गई</p>
      )}
    </li>
  );
}

export function StepNewspaper({
  city,
  onCityChange,
  date,
  onDateChange,
  photo,
  onPhoto,
  match,
  onSearch,
  selected,
  onSelect,
  onUsePhoto,
  onBack,
  onNext,
}: {
  city: string;
  onCityChange: (city: string) => void;
  date: string;
  onDateChange: (date: string) => void;
  photo: string | null;
  onPhoto: (file: File) => void;
  match: MatchState;
  onSearch: () => void;
  selected: NewspaperStory | null;
  onSelect: (story: NewspaperStory) => void;
  /** Uses her own cropped photo as the printed story when the e-paper does not have it. */
  onUsePhoto: (clipping: string) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const today = todayInIndia();
  const result = match.status === "done" ? match.result : null;
  const fallbackCaption = printLabel({ city, date, page: result?.reading.page ?? null });

  if (editing) {
    return (
      <Card>
        <StepTitle hint="ई-पेपर में यह खबर नहीं मिली, इसलिए आपकी फ़ोटो से कटिंग बनेगी।">अख़बार की कटिंग बनाएं</StepTitle>
        <ClippingEditor
          initialPhoto={photo}
          caption={fallbackCaption}
          onCancel={() => setEditing(false)}
          onAccept={(clipping) => {
            setEditing(false);
            onUsePhoto(clipping);
          }}
        />
      </Card>
    );
  }

  const usePhotoButton = (
    <Button variant="secondary" className="w-full" disabled={!photo} onClick={() => setEditing(true)}>
      ✂️ अपनी फ़ोटो से कटिंग बनाएं
    </Button>
  );

  return (
    <Card>
      <StepTitle hint="अख़बार में जहां यह खबर छपी है, उस हिस्से की फ़ोटो लें। हम उसे हिंदुस्तान ई-पेपर में ढूंढेंगे।">
        अख़बार की खबर
      </StepTitle>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold">संस्करण</span>
          <select
            value={city}
            onChange={(event) => onCityChange(event.target.value)}
            className="mt-1 min-h-12 w-full rounded-xl border-2 border-stone-300 bg-white px-3 focus:border-orange-600 focus:outline-none"
          >
            {EDITIONS.map((edition) => (
              <option key={edition.slug} value={edition.slug}>
                {edition.name}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="text-sm font-semibold">अख़बार की तारीख</span>
          <div className="mt-1 flex gap-2">
            <input
              type="date"
              value={date}
              max={today}
              onChange={(event) => event.target.value && onDateChange(event.target.value)}
              aria-label="अख़बार की तारीख"
              className="min-h-12 flex-1 rounded-xl border-2 border-stone-300 px-3 focus:border-orange-600 focus:outline-none"
            />
            <Button variant="secondary" className="px-3" disabled={date === today} onClick={() => onDateChange(today)}>
              आज
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
          <img src={photo} alt="अख़बार की फ़ोटो" className="max-h-[45vh] w-full rounded-xl object-contain ring-1 ring-stone-300" />
        ) : (
          <p className="rounded-xl border-2 border-dashed border-stone-300 p-6 text-center text-stone-600">
            अपने नोट की नहीं, <strong>अख़बार में छपी खबर</strong> की फ़ोटो लें। शीर्षक साफ़ दिखना चाहिए।
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <PhotoPicker label={photo ? "📷 दूसरी फ़ोटो लें" : "📷 अख़बार की फ़ोटो लें"} camera onFile={onPhoto} variant={photo ? "secondary" : "primary"} />
          <PhotoPicker label="🖼️ गैलरी से चुनें" onFile={onPhoto} />
        </div>
        {match.status === "loading" ? (
          <Spinner label="फ़ोटो पढ़ी जा रही है और ई-पेपर में खबर खोजी जा रही है…" />
        ) : (
          <Button className="w-full" disabled={!photo} variant={result ? "secondary" : "primary"} onClick={onSearch}>
            🔎 ई-पेपर में खोजें
          </Button>
        )}
      </div>

      <div className="mt-5 space-y-4">
        {match.status === "error" && <Alert tone="error">{match.message}</Alert>}

        {result?.status === "not_newspaper" && (
          <Alert tone="warning" title="फ़ोटो में अख़बार की खबर नहीं दिखी">
            अख़बार के उस हिस्से की साफ़ फ़ोटो लें जहां खबर का शीर्षक छपा है।
          </Alert>
        )}

        {result?.status === "epaper_error" && (
          <Alert tone="warning" title={result.reason === "not_found" ? "इस तारीख का ई-पेपर नहीं मिला" : "ई-पेपर अभी नहीं खुल रहा"}>
            <p>
              {result.reason === "not_found"
                ? `${formatPrintDate(match.status === "done" ? match.date : date)} का यह संस्करण ई-पेपर पर अभी उपलब्ध नहीं है। तारीख जांचें।`
                : "थोड़ी देर बाद फिर खोजें, या अपनी फ़ोटो से कटिंग बनाएं।"}
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {result.reason === "not_found" && (
                <Button variant="secondary" onClick={() => onDateChange(shiftDate(date, -1))}>
                  एक दिन पहले का अख़बार
                </Button>
              )}
              {usePhotoButton}
            </div>
          </Alert>
        )}

        {result?.status === "none" && (
          <Alert tone="warning" title="ई-पेपर में यह खबर नहीं मिली">
            <p>{result.checked} खबरें देखीं, पर कोई मेल नहीं खाई। तारीख और संस्करण जांचें, या साफ़ फ़ोटो लें।</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Button variant="secondary" onClick={() => onDateChange(shiftDate(date, -1))}>
                एक दिन पहले का अख़बार
              </Button>
              {usePhotoButton}
            </div>
          </Alert>
        )}

        {result?.status === "found" && (
          <>
            <p className="font-semibold">
              {result.candidates[0].match === "strong"
                ? "ई-पेपर में यह खबर मिली। क्या यही है?"
                : "ये खबरें मिलती-जुलती लगीं। सही खबर चुनें:"}
            </p>
            <ul className="space-y-3">
              {result.candidates.map((candidate, index) => (
                <StoryCard
                  key={candidate.story.id}
                  story={candidate.story}
                  label={index === 0 && candidate.match === "strong" ? "सबसे ज़्यादा मेल खाती खबर" : null}
                  selected={selected?.origin === "epaper" && selected.id === candidate.story.id}
                  onSelect={() => onSelect(candidate.story)}
                />
              ))}
            </ul>
            <details className="rounded-xl bg-stone-50 p-3">
              <summary className="cursor-pointer font-semibold">इनमें से कोई नहीं?</summary>
              <p className="my-2 text-stone-700">तारीख या संस्करण बदलकर फिर खोजें, या अपनी फ़ोटो से कटिंग बनाएं।</p>
              {usePhotoButton}
            </details>
          </>
        )}

        {selected?.origin === "photo" && (
          <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-3">
            <p className="font-semibold text-emerald-800">✓ आपकी फ़ोटो की कटिंग चुनी गई</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
            <img src={selected.imageUrl} alt="आपकी बनाई कटिंग" className="mt-2 max-h-64 rounded-lg ring-1 ring-stone-300" />
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-2 sm:grid-cols-[auto_1fr]">
        <Button variant="secondary" onClick={onBack}>
          ← खबर
        </Button>
        <Button disabled={!selected} onClick={onNext}>
          आगे: ऑनलाइन स्रोत →
        </Button>
      </div>
    </Card>
  );
}
