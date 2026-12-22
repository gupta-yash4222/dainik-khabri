"use client";

import { useEffect, useState } from "react";
import { friendlyMessage, postJson, RequestError } from "@/lib/client/api";
import { photoToDataUrl } from "@/lib/client/image";
import { DEFAULT_TONE } from "@/lib/default-tone";
import { fingerprint } from "@/lib/facts";
import type {
  FindSourceResult,
  PrintDetails,
  RewriteResult,
  SelectedSource,
  SourceCandidate,
  TranscribeResult,
  VerifyResult,
} from "@/lib/types";
import { FactCheck, isCurrent, type CheckState } from "./FactCheck";
import { StepCheck } from "./StepCheck";
import { StepEnter, type InputMode } from "./StepEnter";
import { StepPrepare, type DraftStatus } from "./StepPrepare";
import { StepReview } from "./StepReview";
import { StepSource, type SearchState } from "./StepSource";
import { ToneSettings } from "./ToneSettings";
import { Alert, Button, Card, StepTitle } from "./ui";

type Step = 1 | 2 | 3 | 4 | 5;

interface Story {
  step: Step;
  inputMode: InputMode;
  note: string;
  unclear: string[];
  confirmedNote: string;
  draft: string;
  previousDraft: string | null;
  flags: string[];
  search: SearchState;
  source: SelectedSource | null;
  printMode: boolean;
  printDetails: PrintDetails;
  /** Draft checked against her note (catches AI mistakes). */
  draftCheck: CheckState;
  /** Final post checked against the chosen source article or clipping. */
  sourceCheck: CheckState;
}

interface ServerConfig {
  passcodeRequired: boolean;
  aiConfigured: boolean;
  searchConfigured: boolean;
}

const STORY_KEY = "mn:story:v1";
const TONE_KEY = "mn:tone:v1";
const PASSCODE_KEY = "mn:passcode:v1";

const EMPTY_STORY: Story = {
  step: 1,
  inputMode: "type",
  note: "",
  unclear: [],
  confirmedNote: "",
  draft: "",
  previousDraft: null,
  flags: [],
  search: { status: "idle" },
  source: null,
  printMode: false,
  printDetails: { edition: "", date: "", page: "" },
  draftCheck: { status: "idle" },
  sourceCheck: { status: "idle" },
};

type CheckField = "draftCheck" | "sourceCheck";

function draftKey(note: string, draft: string): string {
  return fingerprint("note", note, draft.trim());
}

function sourceKey(source: SelectedSource, draft: string): string {
  return fingerprint(source.kind === "web" ? `web:${source.url}` : `print:${source.clipping}`, draft.trim());
}

const STEP_LABELS = ["लिखें", "जांचें", "ड्राफ़्ट", "स्रोत", "कॉपी"];

function loadStory(): Story {
  try {
    const raw = localStorage.getItem(STORY_KEY);
    if (!raw) return EMPTY_STORY;
    const story = { ...EMPTY_STORY, ...(JSON.parse(raw) as Partial<Story>) };
    // A request that was in flight when the page closed will never finish.
    if (story.search.status === "loading") story.search = { status: "idle" };
    if (story.draftCheck.status === "loading") story.draftCheck = { status: "idle" };
    if (story.sourceCheck.status === "loading") story.sourceCheck = { status: "idle" };
    return story;
  } catch {
    return EMPTY_STORY;
  }
}

function saveStory(story: Story) {
  try {
    localStorage.setItem(STORY_KEY, JSON.stringify(story));
  } catch {
    // Storage full (large clipping): keep the text, drop the image.
    try {
      const withoutImage = story.source?.kind === "print" ? { ...story, source: null } : story;
      localStorage.setItem(STORY_KEY, JSON.stringify(withoutImage));
    } catch {
      // ignore
    }
  }
}

function searchLabel(search: SearchState): string {
  if (search.status === "loading") return "🔎 साथ-साथ दैनिक जागरण की वेबसाइट पर स्रोत खोजा जा रहा है…";
  if (search.status === "error") return "⚠️ स्रोत की खोज नहीं हो सकी। अगले चरण में फिर कोशिश कर सकते हैं।";
  if (search.status === "done") {
    return search.result.status === "found"
      ? `✓ दैनिक जागरण की वेबसाइट पर ${search.result.candidates.length} मिलते-जुलते लेख मिले।`
      : "वेबसाइट पर लेख नहीं मिला। अगले चरण में अख़बार की फ़ोटो लगा सकते हैं।";
  }
  return "";
}

export default function App() {
  const [story, setStory] = useState<Story>(loadStory);
  const [tone, setTone] = useState(() => localStorage.getItem(TONE_KEY) ?? DEFAULT_TONE);
  const [passcode, setPasscode] = useState<string | null>(() => localStorage.getItem(PASSCODE_KEY));
  const [passcodeInput, setPasscodeInput] = useState("");
  const [serverConfig, setServerConfig] = useState<ServerConfig | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeProblem, setTranscribeProblem] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<DraftStatus>({ state: "idle" });
  const [toneOpen, setToneOpen] = useState(false);

  useEffect(() => {
    fetch("/api/config")
      .then((response) => response.json() as Promise<ServerConfig>)
      .then(setServerConfig)
      .catch(() => setServerConfig(null));
  }, []);

  useEffect(() => saveStory(story), [story]);

  const update = (patch: Partial<Story>) => setStory((current) => ({ ...current, ...patch }));

  function handleError(error: unknown): string {
    if (error instanceof RequestError && error.code === "unauthorized") {
      localStorage.removeItem(PASSCODE_KEY);
      setPasscode(null);
    }
    return friendlyMessage(error);
  }

  async function choosePhoto(file: File) {
    setTranscribeProblem(null);
    try {
      setPhoto(await photoToDataUrl(file, 1600));
    } catch {
      setTranscribeProblem("यह फ़ोटो खुल नहीं सकी। दूसरी फ़ोटो चुनें।");
    }
  }

  async function transcribe() {
    if (!photo) return;
    setTranscribing(true);
    setTranscribeProblem(null);
    try {
      const result = await postJson<TranscribeResult>("/api/transcribe", { image: photo }, passcode);
      if (result.readable) {
        update({ note: result.text, unclear: result.unclear, step: 2 });
      } else {
        setTranscribeProblem(result.problem ?? "फ़ोटो में लिखावट साफ़ नहीं दिखी।");
      }
    } catch (error) {
      setTranscribeProblem(handleError(error));
    } finally {
      setTranscribing(false);
    }
  }

  async function runRewrite(note: string) {
    setDraftStatus({ state: "loading" });
    try {
      const result = await postJson<RewriteResult>("/api/rewrite", { note, tone }, passcode);
      setStory((current) =>
        current.confirmedNote !== note
          ? current
          : {
              ...current,
              previousDraft: current.draft.trim() ? current.draft : current.previousDraft,
              draft: result.draft,
              flags: result.flags,
            },
      );
      setDraftStatus({ state: "ready" });
      void runCheck(result.draft, note, null);
    } catch (error) {
      setDraftStatus({ state: "error", message: handleError(error) });
    }
  }

  /** Fact-checks the draft against the source if one is given, otherwise against her note. */
  async function runCheck(draft: string, note: string, source: SelectedSource | null) {
    if (!draft.trim()) return;
    const field: CheckField = source ? "sourceCheck" : "draftCheck";
    const key = source ? sourceKey(source, draft) : draftKey(note, draft);
    const reference = !source
      ? { kind: "note", note }
      : source.kind === "web"
        ? { kind: "web", url: source.url }
        : { kind: "print", clipping: source.clipping };
    const settle = (next: CheckState) =>
      setStory((current) => {
        const check = current[field];
        return check.status === "loading" && check.key === key ? { ...current, [field]: next } : current;
      });
    setStory((current) => ({ ...current, [field]: { status: "loading", key } }));
    try {
      const result = await postJson<VerifyResult>("/api/verify", { post: draft, source: reference }, passcode);
      settle({ status: "done", key, result });
    } catch (error) {
      settle({ status: "error", key, message: handleError(error) });
    }
  }

  /** Runs the final check unless it already ran (or is running) for this exact post and source. */
  function ensureFinalCheck(draft: string, source: SelectedSource | null) {
    const field: CheckField = source ? "sourceCheck" : "draftCheck";
    const key = source ? sourceKey(source, draft) : draftKey(story.confirmedNote, draft);
    const check = story[field];
    if (check.status !== "idle" && check.key === key && check.status !== "error") return;
    void runCheck(draft, story.confirmedNote, source);
  }

  function goToReview() {
    update({ step: 5 });
    ensureFinalCheck(story.draft, story.source);
  }

  async function runSearch(note: string) {
    setStory((current) => ({ ...current, search: { status: "loading", forNote: note } }));
    try {
      const result = await postJson<FindSourceResult>("/api/find-source", { note }, passcode);
      setStory((current) =>
        current.search.status === "loading" && current.search.forNote === note
          ? { ...current, search: { status: "done", forNote: note, result } }
          : current,
      );
    } catch (error) {
      const message = handleError(error);
      setStory((current) =>
        current.search.status === "loading" && current.search.forNote === note
          ? { ...current, search: { status: "error", forNote: note, message } }
          : current,
      );
    }
  }

  function confirmNote() {
    const note = story.note.trim();
    if (!note) return;
    const changed = note !== story.confirmedNote;
    update({
      confirmedNote: note,
      step: 3,
      ...(changed
        ? {
            draft: "",
            previousDraft: null,
            flags: [],
            source: null,
            printMode: false,
            draftCheck: { status: "idle" } as CheckState,
            sourceCheck: { status: "idle" } as CheckState,
          }
        : {}),
    });
    if (changed || !story.draft.trim()) void runRewrite(note);
    const searchedThisNote = story.search.status !== "idle" && story.search.forNote === note;
    if (changed || !searchedThisNote || story.search.status === "error") void runSearch(note);
  }

  function startOver() {
    if (!window.confirm("नई खबर शुरू करें? अभी का नोट, ड्राफ़्ट और स्रोत हट जाएंगे।")) return;
    setStory(EMPTY_STORY);
    setPhoto(null);
    setTranscribeProblem(null);
    setDraftStatus({ state: "idle" });
  }

  function savePasscode() {
    const value = passcodeInput.trim();
    if (!value) return;
    localStorage.setItem(PASSCODE_KEY, value);
    setPasscode(value);
    setPasscodeInput("");
  }

  const finalKey = story.source ? sourceKey(story.source, story.draft) : draftKey(story.confirmedNote, story.draft);
  const finalCheck = story.source ? story.sourceCheck : story.draftCheck;

  const needsPasscode = Boolean(serverConfig?.passcodeRequired && !passcode);
  const setupMissing = serverConfig && (!serverConfig.aiConfigured || !serverConfig.searchConfigured);

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-16 pt-4 sm:px-5">
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold text-orange-800 sm:text-2xl">📰 अख़बार से X पोस्ट</h1>
        <Button variant="link" onClick={() => setToneOpen(true)}>
          🎨 अंदाज़
        </Button>
      </header>

      <nav aria-label="चरण" className="mb-4">
        <ol className="grid grid-cols-5 gap-1 text-center text-xs sm:text-sm">
          {STEP_LABELS.map((label, index) => {
            const number = (index + 1) as Step;
            const current = number === story.step;
            const done = number < story.step;
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={!done}
                  aria-current={current ? "step" : undefined}
                  onClick={() => update({ step: number })}
                  className={`w-full rounded-lg px-1 py-2 font-semibold ${
                    current ? "bg-orange-700 text-white" : done ? "bg-orange-100 text-orange-900 underline" : "bg-stone-200 text-stone-500"
                  }`}
                >
                  {number}. {label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {setupMissing && (
        <div className="mb-4">
          <Alert tone="warning" title="सेटअप अधूरा है (Setup incomplete)">
            {!serverConfig.aiConfigured && <p>AI: set AI_API_KEY and AI_MODEL on the server.</p>}
            {!serverConfig.searchConfigured && <p>Source search: set TAVILY_API_KEY or BRAVE_API_KEY on the server.</p>}
          </Alert>
        </div>
      )}

      {needsPasscode ? (
        <Card>
          <StepTitle hint="यह ऐप पासकोड से सुरक्षित है। एक बार डालने पर याद रहेगा।">पासकोड डालें</StepTitle>
          <form
            className="flex flex-col gap-3 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              savePasscode();
            }}
          >
            <input
              type="password"
              value={passcodeInput}
              onChange={(event) => setPasscodeInput(event.target.value)}
              autoComplete="current-password"
              aria-label="पासकोड"
              className="min-h-12 flex-1 rounded-xl border-2 border-stone-300 px-3 focus:border-orange-600 focus:outline-none"
            />
            <Button type="submit" disabled={!passcodeInput.trim()}>
              आगे बढ़ें
            </Button>
          </form>
        </Card>
      ) : story.step === 1 ? (
        <StepEnter
          mode={story.inputMode}
          onModeChange={(inputMode) => {
            update({ inputMode });
            setTranscribeProblem(null);
          }}
          note={story.note}
          onNoteChange={(note) => update({ note })}
          onNext={() => update({ step: 2, unclear: [] })}
          photo={photo}
          onPhoto={choosePhoto}
          transcribing={transcribing}
          transcribeProblem={transcribeProblem}
          onTranscribe={transcribe}
        />
      ) : story.step === 2 ? (
        <StepCheck
          note={story.note}
          onNoteChange={(note) => update({ note })}
          photo={story.inputMode === "photo" ? photo : null}
          unclear={story.unclear}
          onBack={() => update({ step: 1 })}
          onConfirm={confirmNote}
        />
      ) : story.step === 3 ? (
        <StepPrepare
          confirmedNote={story.confirmedNote}
          draft={story.draft}
          onDraftChange={(draft) => update({ draft })}
          flags={story.flags}
          status={draftStatus}
          previousDraft={story.previousDraft}
          onRestorePrevious={() => update({ draft: story.previousDraft ?? story.draft, previousDraft: story.draft })}
          onRegenerate={() => void runRewrite(story.confirmedNote)}
          onUseNoteAsDraft={() => {
            update({ draft: story.confirmedNote, flags: [] });
            setDraftStatus({ state: "ready" });
          }}
          onOpenTone={() => setToneOpen(true)}
          factCheck={
            story.draft.trim() && draftStatus.state !== "loading" ? (
              <FactCheck
                check={story.draftCheck}
                currentKey={draftKey(story.confirmedNote, story.draft)}
                onRun={() => void runCheck(story.draft, story.confirmedNote, null)}
                onApplySuggestion={(draft) => {
                  update({ draft });
                  void runCheck(draft, story.confirmedNote, null);
                }}
              />
            ) : null
          }
          searchLabel={searchLabel(story.search)}
          onBack={() => update({ step: 2 })}
          onNext={() => update({ step: 4 })}
        />
      ) : story.step === 4 ? (
        <StepSource
          search={story.search}
          onRetrySearch={() => void runSearch(story.confirmedNote)}
          source={story.source}
          onSelectWeb={(candidate: SourceCandidate) =>
            update({
              source: { kind: "web", url: candidate.url, title: candidate.title, publishedAt: candidate.publishedAt },
            })
          }
          onSelectPrint={(clipping) => update({ source: { kind: "print", details: story.printDetails, clipping } })}
          onRemoveSource={() => update({ source: null })}
          printDetails={story.printDetails}
          onPrintDetailsChange={(printDetails) => update({ printDetails })}
          printMode={story.printMode}
          onPrintModeChange={(printMode) => update({ printMode })}
          onBack={() => update({ step: 3 })}
          onNext={goToReview}
        />
      ) : (
        <StepReview
          draft={story.draft}
          onDraftChange={(draft) => update({ draft })}
          source={story.source}
          onChangeSource={() => update({ step: 4 })}
          onRemoveSource={() => {
            update({ source: null });
            ensureFinalCheck(story.draft, null);
          }}
          factCheck={
            <FactCheck
              check={finalCheck}
              currentKey={finalKey}
              onRun={() => void runCheck(story.draft, story.confirmedNote, story.source)}
              onApplySuggestion={(draft) => {
                update({ draft });
                void runCheck(draft, story.confirmedNote, story.source);
              }}
            />
          }
          checkKey={finalKey}
          verdict={isCurrent(finalCheck, finalKey) ? finalCheck.result.verdict : null}
          checkSettled={
            (finalCheck.status === "done" || finalCheck.status === "error") && finalCheck.key === finalKey
          }
          onBack={() => update({ step: 4 })}
          onStartOver={startOver}
        />
      )}

      {toneOpen && (
        <ToneSettings
          tone={tone}
          onClose={() => setToneOpen(false)}
          onSave={(value) => {
            const next = value.trim() || DEFAULT_TONE;
            localStorage.setItem(TONE_KEY, next);
            setTone(next);
            setToneOpen(false);
          }}
        />
      )}
    </div>
  );
}
