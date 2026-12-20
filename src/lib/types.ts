export type MatchLevel = "same" | "related" | "unchecked";

export interface SourceCandidate {
  url: string;
  title: string;
  description: string;
  publishedAt: string | null;
  match: MatchLevel;
  reason: string;
  discrepancies: string[];
}

export type FindSourceResult =
  | { status: "found"; query: string; candidates: SourceCandidate[] }
  | { status: "none"; query: string; checked: number };

export interface PrintDetails {
  edition: string;
  date: string;
  page: string;
}

export type SelectedSource =
  | { kind: "web"; url: string; title: string; publishedAt: string | null }
  | { kind: "print"; details: PrintDetails; clipping: string };

export interface TranscribeResult {
  text: string;
  readable: boolean;
  unclear: string[];
  problem: string | null;
}

export interface RewriteResult {
  draft: string;
  flags: string[];
}

export type ApiErrorCode =
  | "unauthorized"
  | "bad_request"
  | "ai_not_configured"
  | "ai_rate_limited"
  | "ai_error"
  | "search_unavailable";

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string };
}
