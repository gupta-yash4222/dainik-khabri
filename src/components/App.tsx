"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { friendlyMessage, postJson, RequestError } from "@/lib/client/api";
import { photoToDataUrl } from "@/lib/client/image";
import { DEFAULT_TONE } from "@/lib/default-tone";
import { DEFAULT_EDITION, isKnownEdition, todayInIndia } from "@/lib/editions";
import { fingerprint } from "@/lib/facts";
import type {
  FindOnlineResult,
  Interpretation,
  MatchStoryResult,
  NewspaperStory,
  OnlineCandidate,
  ProofreadResult,
  SelectedSource,
  TranscribeResult,
  VerifyResult,
} from "@/lib/types";
import { FactCheck, isCurrent, type CheckState } from "./FactCheck";
import { Settings } from "./Settings";
import { StepFinal, type ProofreadState } from "./StepFinal";
import { StepNewspaper, type MatchState } from "./StepNewspaper";
import { StepOnline, type OnlineState } from "./StepOnline";
import { StepWrite, type InputMode, type InterpretState } from "./StepWrite";
import { Alert, Button, Card, StepTitle } from "./ui";

type Step = 1 | 2 | 3 | 4;

interface Story {
  step: Step;
  inputMode: InputMode;
  note: string;
  unclear: string[];
  interpretation: InterpretState;
  /** The note she confirmed on page 1; everything after page 1 is about this text. */
  confirmedNote: string;
  city: string;
  date: string;
  match: MatchState;
  /** The printed story she confirmed on page 2. */
  newspaper: NewspaperStory | null;
  online: OnlineState;
  source: SelectedSource | null;
  /** The source was chosen by the app (latest article or fallback), not by her; a new search may replace it. */
  sourceAuto: boolean;
  proofread: ProofreadState;
  post: string;
  check: CheckState;
}

interface ServerConfig {
  passcodeRequired: boolean;
  aiConfigured: boolean;
  searchConfigured: boolean;
}

const STORY_KEY = "mn:story:v2";
const TONE_KEY = "mn:tone:v1";
const CITY_KEY = "mn:city:v1";
const PASSCODE_KEY = "mn:passcode:v1";

const STEP_LABELS = ["खबर", "अख़बार", "स्रोत", "जांच"];

function emptyStory(city: string): Story {
  return {
    step: 1,
    inputMode: "type",
    note: "",
    unclear: [],
    interpretation: { status: "idle" },
    confirmedNote: "",
    city,
    date: todayInIndia(),
    match: { status: "idle" },
    newspaper: null,
    online: { status: "idle" },
    source: null,
    sourceAuto: false,
    proofread: { status: "idle" },
    post: "",
    check: { status: "idle" },
  };
}

/** Everything that depends on the printed story, cleared when the story changes. */
const AFTER_NEWSPAPER = {
  online: { status: "idle" } as OnlineState,
  source: null,
  sourceAuto: false,
  proofread: { status: "idle" } as ProofreadState,
  post: "",
  check: { status: "idle" } as CheckState,
} satisfies Partial<Story>;

function storyKey(story: NewspaperStory): string {
  return story.origin === "epaper" ? `epaper:${story.id}` : `photo:${fingerprint(story.imageUrl)}`;
}

function onlineUrl(source: SelectedSource | null): string | null {
  return source?.kind === "web" ? source.url : null;
}

function checkKey(newspaper: NewspaperStory, source: SelectedSource | null, post: string): string {
  return fingerprint(storyKey(newspaper), onlineUrl(source) ?? "print", post.trim());
}

function proofreadKey(note: string, newspaper: NewspaperStory, tone: string): string {
  return fingerprint(note, storyKey(newspaper), tone);
}

function loadCity(): string {
  const city = localStorage.getItem(CITY_KEY);
  return city && isKnownEdition(city) ? city : DEFAULT_EDITION;
}

function loadStory(): Story {
  const empty = emptyStory(loadCity());
  try {
    const raw = localStorage.getItem(STORY_KEY);
    if (!raw) return empty;
    const story: Story = { ...empty, ...(JSON.parse(raw) as Partial<Story>) };
    // A request that was in flight when the page closed will never finish.
    if (story.interpretation.status === "loading") story.interpretation = { status: "idle" };
    if (story.match.status === "loading") story.match = { status: "idle" };
    if (story.online.status === "loading") story.online = { status: "idle" };
    if (story.proofread.status === "loading") story.proofread = { status: "idle" };
    if (story.check.status === "loading") story.check = { status: "idle" };
    if (!story.newspaper && story.step > 2) story.step = 2;
    if (!story.confirmedNote && story.step > 1) story.step = 1;
    return story;
  } catch {
    return empty;
  }
}

function saveStory(story: Story) {
  try {
    localStorage.setItem(STORY_KEY, JSON.stringify(story));
  } catch {
    // Storage full (large photo clipping): keep her text, drop the clipping.
    try {
      const withoutPhoto =
        story.newspaper?.origin === "photo"
          ? { ...story, ...AFTER_NEWSPAPER, newspaper: null, step: Math.min(story.step, 2) as Step }
          : story;
      localStorage.setItem(STORY_KEY, JSON.stringify(withoutPhoto));
    } catch {
      // ignore
    }
  }
}

export default function App() {
  const [story, setStory] = useState<Story>(loadStory);
  const storyRef = useRef(story);
  const latestMatch = useRef<string | null>(null);
  const [tone, setTone] = useState(() => localStorage.getItem(TONE_KEY) ?? DEFAULT_TONE);
  const [defaultCity, setDefaultCity] = useState(loadCity);
  const [passcode, setPasscode] = useState<string | null>(() => localStorage.getItem(PASSCODE_KEY));
  const [passcodeInput, setPasscodeInput] = useState("");
  const [serverConfig, setServerConfig] = useState<ServerConfig | null>(null);
  const [notePhoto, setNotePhoto] = useState<string | null>(null);
  const [paperPhoto, setPaperPhoto] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeProblem, setTranscribeProblem] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    fetch("/api/config")
      .then((response) => response.json() as Promise<ServerConfig>)
      .then(setServerConfig)
      .catch(() => setServerConfig(null));
  }, []);

  useEffect(() => {
    storyRef.current = story;
    saveStory(story);
  }, [story]);

  const update = (patch: Partial<Story>) => setStory((current) => ({ ...current, ...patch }));

  function handleError(error: unknown): string {
    if (error instanceof RequestError && error.code === "unauthorized") {
      localStorage.removeItem(PASSCODE_KEY);
      setPasscode(null);
    }
    return friendlyMessage(error);
  }

  // ---- Page 1: her note -------------------------------------------------------------------

  async function chooseNotePhoto(file: File) {
    setTranscribeProblem(null);
    try {
      setNotePhoto(await photoToDataUrl(file, 1600));
    } catch {
      setTranscribeProblem("यह फ़ोटो खुल नहीं सकी। दूसरी फ़ोटो चुनें।");
    }
  }

  async function transcribe() {
    if (!notePhoto) return;
    setTranscribing(true);
    setTranscribeProblem(null);
    try {
      const result = await postJson<TranscribeResult>("/api/transcribe", { image: notePhoto }, passcode);
      if (result.readable) {
        update({ note: result.text, unclear: result.unclear });
        void interpret(result.text);
      } else {
        setTranscribeProblem(result.problem ?? "फ़ोटो में लिखावट साफ़ नहीं दिखी।");
      }
    } catch (error) {
      setTranscribeProblem(handleError(error));
    } finally {
      setTranscribing(false);
    }
  }

  async function interpret(text: string) {
    const note = text.trim();
    if (!note) return;
    const settle = (next: InterpretState) =>
      setStory((current) =>
        current.interpretation.status === "loading" && current.interpretation.forNote === note
          ? { ...current, interpretation: next }
          : current,
      );
    update({ interpretation: { status: "loading", forNote: note } });
    try {
      const result = await postJson<Interpretation>("/api/interpret", { note }, passcode);
      settle({ status: "done", forNote: note, result });
    } catch (error) {
      settle({ status: "error", forNote: note, message: handleError(error) });
    }
  }

  function confirmNote() {
    const note = story.note.trim();
    if (!note) return;
    if (note === story.confirmedNote) {
      update({ step: 2 });
      return;
    }
    // A changed note needs a fresh proofread and check, but the newspaper story can stay.
    update({
      confirmedNote: note,
      step: 2,
      proofread: { status: "idle" },
      post: "",
      check: { status: "idle" },
    });
  }

  // ---- Page 2: the newspaper story --------------------------------------------------------

  async function choosePaperPhoto(file: File) {
    try {
      const image = await photoToDataUrl(file, 2000);
      setPaperPhoto(image);
      void matchStory(image, story.city, story.date);
    } catch {
      update({ match: { status: "error", message: "यह फ़ोटो खुल नहीं सकी। दूसरी फ़ोटो चुनें।" } });
    }
  }

  async function matchStory(image: string | null, city: string, date: string) {
    if (!image) return;
    const token = fingerprint(image.slice(-2000), city, date);
    const isLatest = () => latestMatch.current === token;
    latestMatch.current = token;
    update({ match: { status: "loading" } });
    try {
      const result = await postJson<MatchStoryResult>(
        "/api/match-story",
        { image, city, date, note: storyRef.current.confirmedNote },
        passcode,
      );
      if (isLatest()) update({ match: { status: "done", result, city, date } });
    } catch (error) {
      const message = handleError(error);
      if (isLatest()) update({ match: { status: "error", message } });
    }
  }
  function changeEdition(patch: { city?: string; date?: string }) {
    const city = patch.city ?? story.city;
    const date = patch.date ?? story.date;
    update({ city, date });
    if (paperPhoto && story.match.status !== "idle") void matchStory(paperPhoto, city, date);
  }

  function selectNewspaper(newspaper: NewspaperStory) {
    const same = story.newspaper && storyKey(story.newspaper) === storyKey(newspaper);
    update(same ? { newspaper } : { newspaper, ...AFTER_NEWSPAPER });
  }

  function goToOnline() {
    const newspaper = story.newspaper;
    if (!newspaper) return;
    update({ step: 3 });
    const key = storyKey(newspaper);
    const search = story.online;
    if (search.status === "idle" || search.status === "error" || search.forKey !== key) void findOnline(newspaper);
  }

  // ---- Page 3: livehindustan.com source ---------------------------------------------------

  async function findOnline(newspaper: NewspaperStory) {
    const key = storyKey(newspaper);
    const settle = (next: OnlineState, source: SelectedSource | null) =>
      setStory((current) => {
        if (current.online.status !== "loading" || current.online.forKey !== key) return current;
        // Never override a source she chose herself; an automatic one is replaced by the new result.
        if (current.source && !current.sourceAuto) return { ...current, online: next };
        if (!source) return { ...current, online: next };
        return { ...current, online: next, source, sourceAuto: true };
      });
    update({ online: { status: "loading", forKey: key } });
    try {
      const result = await postJson<FindOnlineResult>("/api/find-online", { story: newspaper }, passcode);
      let source: SelectedSource | null = null;
      if (result.status === "none") {
        source = { kind: "print", story: newspaper };
      } else if (result.pick) {
        const pick = result.candidates.find((candidate) => candidate.url === result.pick);
        if (pick) source = { kind: "web", url: pick.url, title: pick.title, publishedAt: pick.publishedAt };
      }
      settle({ status: "done", forKey: key, result }, source);
    } catch (error) {
      const message = handleError(error);
      settle({ status: "error", forKey: key, message }, { kind: "print", story: newspaper });
    }
  }

  function selectWeb(candidate: OnlineCandidate) {
    update({
      source: { kind: "web", url: candidate.url, title: candidate.title, publishedAt: candidate.publishedAt },
      sourceAuto: false,
    });
  }

  function goToFinal() {
    const { newspaper, source } = story;
    if (!newspaper || !source) return;
    update({ step: 4 });
    const key = proofreadKey(story.confirmedNote, newspaper, tone);
    const proofread = story.proofread;
    if (!story.post.trim() || proofread.status === "idle" || proofread.key !== key) {
      void runProofread(newspaper, source);
    } else {
      ensureCheck(story.post, newspaper, source);
    }
  }

  // ---- Page 4: proofread, fact-check, post ------------------------------------------------

  async function runProofread(newspaper: NewspaperStory, source: SelectedSource) {
    const note = story.confirmedNote;
    const key = proofreadKey(note, newspaper, tone);
    // Until the corrected text arrives, her own words are the post.
    update({ proofread: { status: "loading", key }, post: note, check: { status: "idle" } });
    let post = note;
    try {
      const result = await postJson<ProofreadResult>("/api/proofread", { post: note, story: newspaper, tone }, passcode);
      const current = storyRef.current;
      if (current.proofread.status !== "loading" || current.proofread.key !== key) return;
      // Keep any edits she made while waiting.
      post = current.post === note ? result.corrected : current.post;
      update({ proofread: { status: "done", key, result }, post });
    } catch (error) {
      const message = handleError(error);
      const current = storyRef.current;
      if (current.proofread.status !== "loading" || current.proofread.key !== key) return;
      post = current.post;
      update({ proofread: { status: "error", key, message } });
    }
    void runCheck(post, newspaper, storyRef.current.source ?? source);
  }

  async function runCheck(post: string, newspaper: NewspaperStory, source: SelectedSource | null) {
    if (!post.trim()) return;
    const key = checkKey(newspaper, source, post);
    const settle = (next: CheckState) =>
      setStory((current) =>
        current.check.status === "loading" && current.check.key === key ? { ...current, check: next } : current,
      );
    update({ check: { status: "loading", key } });
    try {
      const result = await postJson<VerifyResult>(
        "/api/verify",
        { post, story: newspaper, onlineUrl: onlineUrl(source) },
        passcode,
      );
      settle({ status: "done", key, result });
    } catch (error) {
      settle({ status: "error", key, message: handleError(error) });
    }
  }

  /** Runs the check unless it already ran (or is running) for this exact post and source. */
  function ensureCheck(post: string, newspaper: NewspaperStory, source: SelectedSource | null) {
    const key = checkKey(newspaper, source, post);
    const check = story.check;
    if (check.status !== "idle" && check.status !== "error" && check.key === key) return;
    void runCheck(post, newspaper, source);
  }

  function applyVersion(text: string) {
    update({ post: text });
    if (story.newspaper) void runCheck(text, story.newspaper, story.source);
  }

  function startOver() {
    if (!window.confirm("नई खबर शुरू करें? अभी की खबर, अख़बार की फ़ोटो और स्रोत हट जाएंगे।")) return;
    setStory(emptyStory(defaultCity));
    setNotePhoto(null);
    setPaperPhoto(null);
    setTranscribeProblem(null);
  }

  function savePasscode() {
    const value = passcodeInput.trim();
    if (!value) return;
    localStorage.setItem(PASSCODE_KEY, value);
    setPasscode(value);
    setPasscodeInput("");
  }

  const needsPasscode = Boolean(serverConfig?.passcodeRequired && !passcode);
  const { newspaper, source } = story;
  const finalKey = newspaper ? checkKey(newspaper, source, story.post) : "";
  const furthest: Step = !story.confirmedNote ? 1 : !newspaper ? 2 : !source ? 3 : 4;

  let page: ReactNode;
  if (needsPasscode) {
    page = (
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
    );
  } else if (story.step === 1 || !story.confirmedNote) {
    page = (
      <StepWrite
        mode={story.inputMode}
        onModeChange={(inputMode) => {
          update({ inputMode });
          setTranscribeProblem(null);
        }}
        note={story.note}
        onNoteChange={(note) => update({ note })}
        photo={notePhoto}
        onPhoto={chooseNotePhoto}
        transcribing={transcribing}
        transcribeProblem={transcribeProblem}
        onTranscribe={transcribe}
        unclear={story.unclear}
        interpretation={story.interpretation}
        onInterpret={() => void interpret(story.note)}
        onConfirm={confirmNote}
      />
    );
  } else if (story.step === 2 || !newspaper) {
    page = (
      <StepNewspaper
        city={story.city}
        onCityChange={(city) => changeEdition({ city })}
        date={story.date}
        onDateChange={(date) => changeEdition({ date })}
        photo={paperPhoto}
        onPhoto={choosePaperPhoto}
        match={story.match}
        onSearch={() => void matchStory(paperPhoto, story.city, story.date)}
        selected={newspaper}
        onSelect={selectNewspaper}
        onUsePhoto={(clipping) => {
          const reading = story.match.status === "done" ? story.match.result.reading : null;
          selectNewspaper({
            origin: "photo",
            id: "",
            city: story.city,
            date: story.date,
            page: reading?.page ?? null,
            headline: reading?.headline ?? "",
            kicker: "",
            text: reading?.text ?? "",
            imageUrl: clipping,
          });
        }}
        onBack={() => update({ step: 1 })}
        onNext={goToOnline}
      />
    );
  } else if (story.step === 3 || !source) {
    page = (
      <StepOnline
        story={newspaper}
        search={story.online}
        source={source}
        onSelectWeb={selectWeb}
        onUsePrint={() => update({ source: { kind: "print", story: newspaper }, sourceAuto: false })}
        onRetry={() => void findOnline(newspaper)}
        onBack={() => update({ step: 2 })}
        onNext={goToFinal}
      />
    );
  } else {
    const check = story.check;
    page = (
      <StepFinal
        note={story.confirmedNote}
        story={newspaper}
        source={source}
        proofread={story.proofread}
        onRetryProofread={() => void runProofread(newspaper, source)}
        post={story.post}
        onPostChange={(post) => update({ post })}
        onUseVersion={applyVersion}
        factCheck={
          story.proofread.status === "loading" ? null : (
            <FactCheck
              check={check}
              currentKey={finalKey}
              onRun={() => void runCheck(story.post, newspaper, source)}
              onApplySuggestion={applyVersion}
            />
          )
        }
        checkKey={finalKey}
        verdict={isCurrent(check, finalKey) ? check.result.verdict : null}
        checkSettled={(check.status === "done" || check.status === "error") && check.key === finalKey}
        onChangeSource={() => update({ step: 3 })}
        onBack={() => update({ step: 3 })}
        onStartOver={startOver}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-16 pt-4 sm:px-5">
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold text-orange-800 sm:text-2xl">📰 हिंदुस्तान से X पोस्ट</h1>
        <Button variant="link" onClick={() => setSettingsOpen(true)}>
          ⚙️ सेटिंग
        </Button>
      </header>

      <nav aria-label="चरण" className="mb-4">
        <ol className="grid grid-cols-4 gap-1 text-center text-xs sm:text-sm">
          {STEP_LABELS.map((label, index) => {
            const number = (index + 1) as Step;
            const current = number === story.step;
            const reachable = number <= furthest && !current;
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={!reachable}
                  aria-current={current ? "step" : undefined}
                  onClick={() => {
                    if (number === 3) goToOnline();
                    else if (number === 4) goToFinal();
                    else update({ step: number });
                  }}
                  className={`w-full rounded-lg px-1 py-2 font-semibold ${
                    current
                      ? "bg-orange-700 text-white"
                      : reachable
                        ? "bg-orange-100 text-orange-900 underline"
                        : "bg-stone-200 text-stone-500"
                  }`}
                >
                  {number}. {label}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {serverConfig && (!serverConfig.aiConfigured || !serverConfig.searchConfigured) && (
        <div className="mb-4">
          <Alert tone={serverConfig.aiConfigured ? "info" : "warning"} title="सेटअप अधूरा है (Setup incomplete)">
            {!serverConfig.aiConfigured && <p>AI: set AI_API_KEY and AI_MODEL on the server.</p>}
            {!serverConfig.searchConfigured && (
              <p>
                Online source search: set TAVILY_API_KEY or BRAVE_API_KEY for older livehindustan.com articles (the
                recent-news sitemap works without it).
              </p>
            )}
          </Alert>
        </div>
      )}

      {page}

      {settingsOpen && (
        <Settings
          tone={tone}
          city={defaultCity}
          onClose={() => setSettingsOpen(false)}
          onSave={({ tone: nextTone, city }) => {
            const value = nextTone.trim() || DEFAULT_TONE;
            localStorage.setItem(TONE_KEY, value);
            setTone(value);
            if (isKnownEdition(city)) {
              localStorage.setItem(CITY_KEY, city);
              setDefaultCity(city);
              if (story.match.status === "idle") update({ city });
            }
            setSettingsOpen(false);
          }}
        />
      )}
    </div>
  );
}
