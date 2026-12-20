import type { FindSourceResult, MatchLevel, SourceCandidate } from "../types";
import { parseArticleMetadata, toJagranArticleUrl } from "./jagran";
import type { SearchHit } from "./search";

export interface CandidateArticle {
  url: string;
  title: string;
  description: string;
  publishedAt: string | null;
}

export interface Assessment {
  index: number;
  match: "same" | "related" | "different";
  reason: string;
  discrepancies: string[];
}

export interface FindSourceDeps {
  makeQuery(note: string): Promise<string>;
  search(query: string): Promise<SearchHit[]>;
  fetchHtml(url: string): Promise<{ finalUrl: string; html: string } | null>;
  assess(note: string, articles: CandidateArticle[]): Promise<Assessment[]>;
}

const MAX_CANDIDATES = 5;
const UNCHECKED_REASON = "मिलान की अपने-आप जांच नहीं हो सकी। लेख खोलकर खुद देखें।";

/** Builds a fallback search query from the note itself when the AI query step fails. */
export function fallbackQuery(note: string): string {
  return note.replace(/\s+/g, " ").trim().split(" ").slice(0, 12).join(" ");
}

async function verifyArticle(
  url: string,
  fetchHtml: FindSourceDeps["fetchHtml"],
): Promise<CandidateArticle | null> {
  const page = await fetchHtml(url).catch(() => null);
  if (!page) return null;
  const finalUrl = toJagranArticleUrl(page.finalUrl);
  if (!finalUrl) return null;
  const meta = parseArticleMetadata(page.html);
  if (!meta.isArticle || !meta.title) return null;
  const canonical = meta.canonicalUrl ? toJagranArticleUrl(meta.canonicalUrl) : null;
  return {
    url: canonical ?? finalUrl,
    title: meta.title,
    description: meta.description,
    publishedAt: meta.publishedAt,
  };
}

/**
 * Finds Dainik Jagran articles matching the note. Every returned URL comes from a search result
 * that was opened and confirmed to be an individual jagran.com article; nothing is guessed.
 * Search failures propagate so callers can tell "search unavailable" apart from "no match".
 */
export async function findSource(note: string, deps: FindSourceDeps): Promise<FindSourceResult> {
  const query = await deps.makeQuery(note).catch(() => fallbackQuery(note));
  const hits = await deps.search(query);

  const urls: string[] = [];
  for (const hit of hits) {
    const url = toJagranArticleUrl(hit.url);
    if (url && !urls.includes(url)) urls.push(url);
    if (urls.length === MAX_CANDIDATES) break;
  }

  const verified = (await Promise.all(urls.map((url) => verifyArticle(url, deps.fetchHtml)))).filter(
    (article): article is CandidateArticle => article !== null,
  );
  const articles = verified.filter(
    (article, index) => verified.findIndex((other) => other.url === article.url) === index,
  );
  if (articles.length === 0) return { status: "none", query, checked: urls.length };

  let assessments: Assessment[] | null = null;
  try {
    assessments = await deps.assess(note, articles);
  } catch {
    assessments = null;
  }

  const candidates: SourceCandidate[] = [];
  articles.forEach((article, index) => {
    const assessment = assessments?.find((a) => a.index === index);
    if (assessments && assessment?.match === "different") return;
    const match: MatchLevel = assessment ? assessment.match as MatchLevel : "unchecked";
    candidates.push({
      ...article,
      match,
      reason: assessment?.reason || UNCHECKED_REASON,
      discrepancies: assessment?.discrepancies ?? [],
    });
  });

  const order: Record<MatchLevel, number> = { same: 0, related: 1, unchecked: 2 };
  candidates.sort((a, b) => order[a.match] - order[b.match]);

  if (candidates.length === 0) return { status: "none", query, checked: articles.length };
  return { status: "found", query, candidates };
}
