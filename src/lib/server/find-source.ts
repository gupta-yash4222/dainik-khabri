import type { FindSourceResult, MatchLevel, SourceCandidate } from "../types";
import { parseArticleMetadata, toJagranArticleUrl } from "./jagran";
import type { SearchHit } from "./search";
import { rankSitemapEntries, type SitemapEntry } from "./sitemap";

export interface CandidateArticle {
  url: string;
  title: string;
  description: string;
  publishedAt: string | null;
  /** Article text, used for checking; not sent to the browser. */
  body: string;
}

export interface Assessment {
  index: number;
  match: "same" | "related" | "different";
  reason: string;
  discrepancies: string[];
}

export interface FindSourceDeps {
  /** Search keywords (mostly Hindi) plus English spellings of key names for matching Jagran's English tags. */
  makeQuery(note: string): Promise<{ query: string; english: string }>;
  search(query: string): Promise<SearchHit[]>;
  /** Jagran's latest-articles list (about the last two days). */
  recent(): Promise<SitemapEntry[]>;
  fetchHtml(url: string): Promise<{ finalUrl: string; html: string } | null>;
  assess(note: string, articles: CandidateArticle[]): Promise<Assessment[]>;
}

const MAX_RECENT_CANDIDATES = 4;
const MAX_CANDIDATES = 8;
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
    body: meta.body,
  };
}

/**
 * Finds Dainik Jagran articles matching the note, from Jagran's latest-articles sitemap (fresh
 * stories) and web search (older stories). Every returned URL was opened and confirmed to be an
 * individual jagran.com article; nothing is guessed. "none" is returned only when both sources
 * worked; if either failed and nothing matched, the error is thrown so callers can report
 * "search unavailable" instead of a misleading "no match".
 */
export async function findSource(note: string, deps: FindSourceDeps): Promise<FindSourceResult> {
  const { query, english } = await deps
    .makeQuery(note)
    .catch(() => ({ query: fallbackQuery(note), english: "" }));
  const [searchResult, recentResult] = await Promise.allSettled([deps.search(query), deps.recent()]);
  const failure =
    searchResult.status === "rejected"
      ? searchResult.reason
      : recentResult.status === "rejected"
        ? recentResult.reason
        : null;

  const recentUrls =
    recentResult.status === "fulfilled"
      ? rankSitemapEntries(recentResult.value, [note, query, english], MAX_RECENT_CANDIDATES).map((entry) => entry.url)
      : [];
  const searchUrls = searchResult.status === "fulfilled" ? searchResult.value.map((hit) => hit.url) : [];

  const urls: string[] = [];
  for (const raw of [...recentUrls, ...searchUrls]) {
    const url = toJagranArticleUrl(raw);
    if (url && !urls.includes(url)) urls.push(url);
    if (urls.length === MAX_CANDIDATES) break;
  }

  const verified = (await Promise.all(urls.map((url) => verifyArticle(url, deps.fetchHtml)))).filter(
    (article): article is CandidateArticle => article !== null,
  );
  const articles = verified.filter(
    (article, index) => verified.findIndex((other) => other.url === article.url) === index,
  );
  if (articles.length === 0) {
    if (failure) throw failure;
    return { status: "none", query, checked: urls.length };
  }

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
      url: article.url,
      title: article.title,
      description: article.description,
      publishedAt: article.publishedAt,
      match,
      reason: assessment?.reason || UNCHECKED_REASON,
      discrepancies: assessment?.discrepancies ?? [],
    });
  });

  const order: Record<MatchLevel, number> = { same: 0, related: 1, unchecked: 2 };
  candidates.sort((a, b) => order[a.match] - order[b.match]);

  if (candidates.length === 0) {
    if (failure) throw failure;
    return { status: "none", query, checked: articles.length };
  }
  return { status: "found", query, candidates };
}
