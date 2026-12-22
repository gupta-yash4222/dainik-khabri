"use client";

import { useState, type ReactNode } from "react";
import twitter from "twitter-text";
import { composePost, printLabel } from "@/lib/citation";
import { epaperImageSrc } from "@/lib/client/api";
import { captionImage } from "@/lib/client/image";
import type { NewspaperStory, ProofreadResult, SelectedSource, Verdict } from "@/lib/types";
import { formatPublished } from "./StepOnline";
import { Alert, Button, Card, Spinner, StepTitle } from "./ui";

export type ProofreadState =
  | { status: "idle" }
  | { status: "loading"; key: string }
  | { status: "done"; key: string; result: ProofreadResult }
  | { status: "error"; key: string; message: string };

function ClippingDownload({ story }: { story: NewspaperStory }) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");

  async function download() {
    setState("busy");
    try {
      // Her own clipping already carries the citation strip; e-paper crops get one added here.
      const image =
        story.origin === "photo" ? story.imageUrl : await captionImage(epaperImageSrc(story.imageUrl), printLabel(story));
      const link = document.createElement("a");
      link.href = image;
      link.download = `hindustan-${story.city}-${story.date}${story.page ? `-page-${story.page}` : ""}.jpg`;
      link.click();
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="space-y-2">
      <Button variant="secondary" className="w-full" disabled={state === "busy"} onClick={download}>
        {state === "busy" ? "तैयार हो रही है…" : "⬇️ अख़बार की कटिंग डाउनलोड करें"}
      </Button>
      {state === "failed" && <Alert tone="error">कटिंग डाउनलोड नहीं हो सकी। फिर कोशिश करें।</Alert>}
      <Alert tone="info">X पर पोस्ट करते समय यह कटिंग फ़ोटो के रूप में अलग से जोड़ें। कॉपी किए टेक्स्ट में फ़ोटो नहीं आती।</Alert>
    </div>
  );
}

export function StepFinal({
  note,
  story,
  source,
  proofread,
  onRetryProofread,
  post,
  onPostChange,
  onUseVersion,
  factCheck,
  checkKey,
  verdict,
  checkSettled,
  onChangeSource,
  onBack,
  onStartOver,
}: {
  note: string;
  story: NewspaperStory;
  source: SelectedSource;
  proofread: ProofreadState;
  onRetryProofread: () => void;
  post: string;
  onPostChange: (post: string) => void;
  /** Puts a version (corrected or suggested) into the post box and re-checks it. */
  onUseVersion: (text: string) => void;
  factCheck: ReactNode;
  /** Identifies the post and source the latest check applies to. */
  checkKey: string;
  /** Verdict of the check for exactly this post and source, if it has finished. */
  verdict: Verdict | null;
  /** The check for this post and source has finished or failed. */
  checkSettled: boolean;
  onChangeSource: () => void;
  onBack: () => void;
  onStartOver: () => void;
}) {
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const [confirmedKey, setConfirmedKey] = useState<string | null>(null);
  const verified = verdict === "pass";
  const confirmed = confirmedKey === checkKey;
  const canCopy = Boolean(post.trim()) && (verified || confirmed);
  const confirmLabel =
    verdict === "fail"
      ? "मैंने अख़बार की खबर खुद पढ़ ली है। पोस्ट सही है, ऊपर की जांच गलत है।"
      : "मैंने अख़बार की खबर खुद पढ़कर पोस्ट की हर बात जांच ली है।";
  const fullPost = composePost(post, source);
  const { weightedLength } = twitter.parseTweet(fullPost);
  const over = weightedLength > 280;
  const result = proofread.status === "done" ? proofread.result : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(fullPost);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <Card>
      <StepTitle hint="आपकी खबर में सिर्फ़ व्याकरण सुधारा गया है और हर तथ्य अख़बार से मिलाया गया है।">जांच और पोस्ट</StepTitle>

      <section aria-labelledby="proofread-title" className="space-y-3">
        <h3 id="proofread-title" className="font-semibold">
          1. व्याकरण सुधार
        </h3>
        {proofread.status === "loading" || proofread.status === "idle" ? (
          <Spinner label="वर्तनी और व्याकरण जांचे जा रहे हैं…" />
        ) : proofread.status === "error" ? (
          <Alert tone="error" title="व्याकरण जांच नहीं हो सकी">
            <p>{proofread.message}</p>
            <p className="mt-1">तब तक आपकी लिखी खबर ही नीचे पोस्ट में है; तथ्यों की जांच फिर भी होगी।</p>
            <Button className="mt-2" onClick={onRetryProofread}>
              फिर कोशिश करें
            </Button>
          </Alert>
        ) : (
          result && (
            <>
              {result.changes.length === 0 ? (
                <Alert tone="success">✓ कोई व्याकरण या वर्तनी की गलती नहीं मिली।</Alert>
              ) : (
                <div className="rounded-2xl border-2 border-stone-200 p-4">
                  <p className="font-semibold">{result.changes.length} सुधार किए गए:</p>
                  <ul className="mt-2 space-y-1">
                    {result.changes.map((change, index) => (
                      <li key={`${index}-${change.from}`}>
                        <span className="text-red-800 line-through">{change.from}</span> →{" "}
                        <span className="font-semibold text-emerald-800">{change.to}</span>
                        {change.why && <span className="block text-sm text-stone-600">{change.why}</span>}
                      </li>
                    ))}
                  </ul>
                  {post.trim() !== result.corrected.trim() && (
                    <Button variant="link" onClick={() => onUseVersion(result.corrected)}>
                      सुधरा हुआ रूप पोस्ट में लगाएं
                    </Button>
                  )}
                </div>
              )}
              <details className="rounded-xl bg-stone-50 p-3">
                <summary className="cursor-pointer text-stone-700">आपकी मूल खबर देखें</summary>
                <p className="mt-2 whitespace-pre-wrap">{note}</p>
              </details>
            </>
          )
        )}
      </section>

      {result?.better && (
        <section aria-labelledby="better-title" className="mt-5 rounded-2xl border-2 border-sky-300 bg-sky-50 p-4">
          <h3 id="better-title" className="font-semibold">
            💡 सुझाव: बेहतर पोस्ट (चाहें तो)
          </h3>
          {result.betterWhy && <p className="text-sm text-stone-700">{result.betterWhy}</p>}
          <p className="mt-2 whitespace-pre-wrap rounded-xl bg-white p-3 ring-1 ring-sky-200">{result.better}</p>
          {post.trim() === result.better.trim() ? (
            <p className="mt-2 font-semibold text-sky-900">✓ यही पोस्ट में लगा है</p>
          ) : (
            <Button variant="secondary" className="mt-2" onClick={() => onUseVersion(result.better!)}>
              यह सुझाव इस्तेमाल करें
            </Button>
          )}
          {result.corrected.trim() && post.trim() === result.better.trim() && (
            <Button variant="link" className="ms-4" onClick={() => onUseVersion(result.corrected)}>
              अपनी खबर पर लौटें
            </Button>
          )}
        </section>
      )}

      <label className="mt-5 block">
        <span className="mb-2 block font-semibold">2. पोस्ट (बदल सकते हैं)</span>
        <textarea
          value={post}
          onChange={(event) => {
            onPostChange(event.target.value);
            setCopied(null);
          }}
          rows={6}
          className="w-full rounded-xl border-2 border-stone-300 p-3 leading-relaxed focus:border-orange-600 focus:outline-none"
        />
      </label>

      <div className="mt-5">
        <p className="mb-2 font-semibold">3. तथ्यों की जांच ({source.kind === "web" ? "अख़बार और ऑनलाइन लेख से" : "अख़बार की खबर से"})</p>
        {factCheck}
      </div>

      <div className="mt-5">
        <p className="mb-2 font-semibold">स्रोत</p>
        <div className="rounded-2xl border-2 border-stone-200 p-4">
          {source.kind === "web" ? (
            <>
              <p className="font-semibold">लाइव हिंदुस्तान: {source.title}</p>
              <p className="text-sm text-stone-600">🕒 {formatPublished(source.publishedAt)}</p>
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="block break-all text-orange-800 underline">
                {source.url}
              </a>
            </>
          ) : (
            <>
              <p className="font-semibold">{printLabel(story)}</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- proxied e-paper image or local data URL */}
              <img src={epaperImageSrc(story.imageUrl)} alt="अख़बार की कटिंग" className="mt-2 max-h-64 rounded-lg ring-1 ring-stone-300" />
            </>
          )}
          <Button variant="link" onClick={onChangeSource}>
            स्रोत बदलें
          </Button>
        </div>
      </div>

      <div className="mt-5">
        <p className="mb-2 font-semibold">4. X पर ऐसी दिखेगी:</p>
        <div className="whitespace-pre-wrap break-words rounded-2xl bg-stone-100 p-4 leading-relaxed">{fullPost}</div>
        <p className={`mt-1 text-sm ${over ? "font-semibold text-red-800" : "text-stone-600"}`}>
          {weightedLength}/280 अक्षर
          {over && " — बिना Premium वाले X खाते में यह पोस्ट नहीं जाएगी। छोटा करें या सुझाई गई पोस्ट लें।"}
        </p>
      </div>

      <div className="mt-5 space-y-3">
        {!verified && checkSettled && (
          <label className="flex items-start gap-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmedKey(event.target.checked ? checkKey : null)}
              className="mt-1 h-5 w-5 shrink-0 accent-orange-700"
            />
            <span>{confirmLabel}</span>
          </label>
        )}
        {!canCopy && !checkSettled && <p className="text-sm text-stone-600">तथ्यों की जांच पूरी होने के बाद पोस्ट कॉपी कर सकेंगे।</p>}
        <Button className="w-full" onClick={copy} disabled={!canCopy}>
          📋 पोस्ट कॉपी करें
        </Button>
        {copied === "ok" && <Alert tone="success">कॉपी हो गया ✓ अब X ऐप खोलें और पेस्ट करें।</Alert>}
        {copied === "failed" && <Alert tone="error">कॉपी नहीं हो सका। ऊपर वाले बॉक्स से टेक्स्ट दबाकर रखें और कॉपी करें।</Alert>}
        {source.kind === "print" && <ClippingDownload story={story} />}
      </div>

      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Button variant="secondary" onClick={onBack}>
          ← ऑनलाइन स्रोत
        </Button>
        <Button variant="danger" onClick={onStartOver}>
          नई खबर शुरू करें
        </Button>
      </div>
    </Card>
  );
}
