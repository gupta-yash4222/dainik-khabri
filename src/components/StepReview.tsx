"use client";

import { useState } from "react";
import twitter from "twitter-text";
import { composePost, printLabel } from "@/lib/citation";
import type { SelectedSource } from "@/lib/types";
import { Alert, Button, Card, StepTitle } from "./ui";

export function StepReview({
  draft,
  onDraftChange,
  source,
  onChangeSource,
  onRemoveSource,
  onBack,
  onStartOver,
}: {
  draft: string;
  onDraftChange: (draft: string) => void;
  source: SelectedSource | null;
  onChangeSource: () => void;
  onRemoveSource: () => void;
  onBack: () => void;
  onStartOver: () => void;
}) {
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const post = composePost(draft, source);
  const { weightedLength } = twitter.parseTweet(post);
  const over = weightedLength > 280;

  async function copy() {
    try {
      await navigator.clipboard.writeText(post);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <Card>
      <StepTitle hint="आख़िरी बार पढ़ लें। कॉपी करके X ऐप में खुद पोस्ट करें।">पोस्ट देखें और कॉपी करें</StepTitle>

      <label className="block">
        <span className="mb-2 block font-semibold">पोस्ट</span>
        <textarea
          value={draft}
          onChange={(event) => {
            onDraftChange(event.target.value);
            setCopied(null);
          }}
          rows={7}
          className="w-full rounded-xl border-2 border-stone-300 p-3 leading-relaxed focus:border-orange-600 focus:outline-none"
        />
      </label>

      <div className="mt-4">
        <p className="mb-2 font-semibold">स्रोत</p>
        {!source ? (
          <Alert tone="warning" title="अभी कोई स्रोत नहीं जुड़ा है">
            <p>बिना स्रोत के पाठक खबर की जांच नहीं कर पाएंगे।</p>
            <Button variant="link" onClick={onChangeSource}>
              स्रोत जोड़ें
            </Button>
          </Alert>
        ) : (
          <div className="rounded-2xl border-2 border-stone-200 p-4">
            {source.kind === "web" ? (
              <>
                <p className="font-semibold">दैनिक जागरण वेबसाइट: {source.title}</p>
                <a href={source.url} target="_blank" rel="noopener noreferrer" className="block break-all text-orange-800 underline">
                  {source.url}
                </a>
              </>
            ) : (
              <>
                <p className="font-semibold">{printLabel(source.details)}</p>
                {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
                <img src={source.clipping} alt="अख़बार की क्लिपिंग" className="mt-2 max-h-64 rounded-lg ring-1 ring-stone-300" />
              </>
            )}
            <div className="mt-2 flex flex-wrap gap-x-5">
              <Button variant="link" onClick={onChangeSource}>
                स्रोत बदलें
              </Button>
              <Button variant="link" onClick={onRemoveSource}>
                स्रोत हटाएं
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-5">
        <p className="mb-2 font-semibold">X पर ऐसी दिखेगी:</p>
        <div className="whitespace-pre-wrap break-words rounded-2xl bg-stone-100 p-4 leading-relaxed">{post}</div>
        <p className={`mt-1 text-sm ${over ? "font-semibold text-red-800" : "text-stone-600"}`}>
          {weightedLength}/280 अक्षर
          {over && " — बिना Premium वाले X खाते में यह पोस्ट नहीं जाएगी। छोटा करें।"}
        </p>
      </div>

      <div className="mt-5 space-y-3">
        <Button className="w-full" onClick={copy} disabled={!draft.trim()}>
          📋 पोस्ट कॉपी करें
        </Button>
        {copied === "ok" && <Alert tone="success">कॉपी हो गया ✓ अब X ऐप खोलें और पेस्ट करें।</Alert>}
        {copied === "failed" && (
          <Alert tone="error">कॉपी नहीं हो सका। ऊपर वाले बॉक्स से टेक्स्ट दबाकर रखें और कॉपी करें।</Alert>
        )}
        {source?.kind === "print" && (
          <>
            <a
              href={source.clipping}
              download="dainik-jagran-clipping.jpg"
              className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-stone-300 bg-white px-5 font-semibold hover:border-stone-500"
            >
              ⬇️ क्लिपिंग डाउनलोड करें
            </a>
            <Alert tone="info">X पर पोस्ट करते समय यह क्लिपिंग फ़ोटो के रूप में अलग से जोड़ें। कॉपी किए टेक्स्ट में फ़ोटो नहीं आती।</Alert>
          </>
        )}
      </div>

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Button variant="secondary" onClick={onBack}>
          ← स्रोत
        </Button>
        <Button variant="danger" onClick={onStartOver}>
          नई खबर शुरू करें
        </Button>
      </div>
    </Card>
  );
}
