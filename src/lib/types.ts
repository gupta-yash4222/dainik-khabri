export interface TranscribeResult {
  text: string;
  readable: boolean;
  unclear: string[];
  problem: string | null;
}

export interface InterpretedFact {
  label: string;
  value: string;
}

/** How the app understood her note, shown back to her for confirmation. */
export interface Interpretation {
  summary: string;
  facts: InterpretedFact[];
  unclear: string[];
}

/**
 * The printed Hindustan story her post is about. Normally found in the e-paper ("epaper"); if the
 * e-paper does not have it, her own cropped photo of the article is used instead ("photo").
 */
export interface NewspaperStory {
  origin: "epaper" | "photo";
  /** E-paper story ID ("" for a photo). */
  id: string;
  city: string;
  /** Issue date, YYYY-MM-DD. */
  date: string;
  page: number | null;
  headline: string;
  kicker: string;
  /** Article text: from the e-paper, or read from her photo. */
  text: string;
  /** Cropped article image: an e-paper URL, or a data URL of her cropped photo. */
  imageUrl: string;
}

export type StoryMatchLevel = "strong" | "possible";

export interface StoryCandidate {
  story: NewspaperStory;
  match: StoryMatchLevel;
}

export interface PhotoReading {
  isNewspaper: boolean;
  headline: string;
  text: string;
  page: number | null;
}

export type MatchStoryResult =
  | { status: "found"; reading: PhotoReading; candidates: StoryCandidate[] }
  | { status: "none"; reading: PhotoReading; checked: number }
  | { status: "not_newspaper"; reading: PhotoReading }
  /** The photo was read but the e-paper could not be searched. */
  | { status: "epaper_error"; reading: PhotoReading; reason: "not_found" | "unavailable"; message: string };

export type MatchLevel = "same" | "related" | "unchecked";

export interface OnlineCandidate {
  url: string;
  title: string;
  description: string;
  publishedAt: string | null;
  match: MatchLevel;
  reason: string;
  discrepancies: string[];
}

export type FindOnlineResult =
  | {
      status: "found";
      candidates: OnlineCandidate[];
      /** The latest same-story article, or null when the latest ones tie and she must choose. */
      pick: string | null;
      /** URLs of the tied latest articles she must choose between ([] when there is a pick). */
      tied: string[];
    }
  | { status: "none"; checked: number };

export type SelectedSource =
  | { kind: "web"; url: string; title: string; publishedAt: string | null }
  | { kind: "print"; story: NewspaperStory };

export interface ProofreadChange {
  from: string;
  to: string;
  why: string;
}

export interface ProofreadResult {
  /** Her text with only spelling, grammar and punctuation corrected. */
  corrected: string;
  changes: ProofreadChange[];
  /** An optional improved post, if the AI has one; null otherwise. */
  better: string | null;
  betterWhy: string;
}

export type ClaimStatus = "supported" | "contradicted" | "missing" | "opinion";

export interface CheckedClaim {
  claim: string;
  status: ClaimStatus;
  explanation: string;
}

/** "pass": every fact is in the reference; "check": something is unconfirmed; "fail": something conflicts. */
export type Verdict = "pass" | "check" | "fail";

export interface VerifyResult {
  verdict: Verdict;
  /** "newspaper": the printed e-paper story; "newspaper+online": the e-paper story and the online article. */
  against: "newspaper" | "newspaper+online";
  claims: CheckedClaim[];
  /** Numbers in the post that the reference does not contain (checked without AI). */
  unsupportedNumbers: string[];
  /** Corrected post when something conflicts or is unconfirmed. */
  suggestion: string | null;
}

export type ApiErrorCode =
  | "unauthorized"
  | "bad_request"
  | "ai_not_configured"
  | "ai_rate_limited"
  | "ai_error"
  | "search_unavailable"
  | "source_unavailable"
  | "epaper_unavailable";

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string };
}
