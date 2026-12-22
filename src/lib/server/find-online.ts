import { tokenize } from "../text-match";
import type {
  FindOnlineResult,
  MatchLevel,
  NewspaperStory,
  OnlineCandidate,
} from "../types";
import {
  parseArticleMetadata,
  rankSitemapEntries,
  toLiveHindustanArticleUrl,
  type SitemapEntry,
} from "./livehindustan";
import type { SearchHit } from "./search";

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

export interface SearchQueries {
  hindi: string;
  english: string;
}

export interface FindOnlineDeps {
  /** AI-written search queries; on failure the printed headline's words are used. */
  queries(story: NewspaperStory): Promise<SearchQueries>;
  search(query: string): Promise<SearchHit[]>;
  /** livehindustan.com's latest-articles list (about the last four days). */
  recent(): Promise<SitemapEntry[]>;
  fetchHtml(url: string): Promise<{ finalUrl: string; html: string } | null>;
  assess(
    story: NewspaperStory,
    articles: CandidateArticle[],
  ): Promise<Assessment[]>;
}

const MAX_RECENT_CANDIDATES = 4;
const MAX_CANDIDATES = 10;
const UNCHECKED_REASON = "मिलान की अपने-आप जांच नहीं हो सकी। लेख खोलकर खुद देखें।";

/** Search keywords from the printed headline (or the start of the text): distinctive words only. */
export function storyQuery(story: NewspaperStory): string {
  const words = tokenize(
    `${story.headline} ${story.kicker}`.replace(/●/g, " "),
  );
  const source =
    words.length >= 3 ? words : tokenize(`${story.headline} ${story.text}`);
  return [...new Set(source)].slice(0, 12).join(" ");
}

function publishedMinute(value: string | null): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : Math.floor(time / 60_000);
}

/**
 * Orders same-story articles newest first and picks the latest. When the newest ones were
 * published in the same minute, or their dates are unknown, there is no pick and she must choose.
 */
export function pickLatest(candidates: OnlineCandidate[]): {
  pick: string | null;
  tied: string[];
  ordered: OnlineCandidate[];
} {
  const order: Record<MatchLevel, number> = {
    same: 0,
    related: 1,
    unchecked: 2,
  };
  const ordered = [...candidates].sort((a, b) => {
    if (order[a.match] !== order[b.match])
      return order[a.match] - order[b.match];
    return (
      (publishedMinute(b.publishedAt) ?? -Infinity) -
      (publishedMinute(a.publishedAt) ?? -Infinity)
    );
  });
  const same = ordered.filter((candidate) => candidate.match === "same");
  if (same.length === 0) return { pick: null, tied: [], ordered };
  if (same.length === 1) return { pick: same[0].url, tied: [], ordered };

  // An undated article could be the newest, so it ties with the newest dated one.
  const latest = publishedMinute(same[0].publishedAt);
  const tied = same.filter((candidate) => {
    const minute = publishedMinute(candidate.publishedAt);
    return minute === null || minute === latest;
  });
  if (tied.length > 1)
    return {
      pick: null,
      tied: tied.map((candidate) => candidate.url),
      ordered,
    };
  return { pick: same[0].url, tied: [], ordered };
}

async function verifyArticle(
  url: string,
  fetchHtml: FindOnlineDeps["fetchHtml"],
): Promise<CandidateArticle | null> {
  const page = await fetchHtml(url).catch(() => null);
  if (!page) return null;
  const finalUrl = toLiveHindustanArticleUrl(page.finalUrl);
  if (!finalUrl) return null;
  const meta = parseArticleMetadata(page.html);
  if (!meta.isArticle || !meta.title) return null;
  const canonical = meta.canonicalUrl
    ? toLiveHindustanArticleUrl(meta.canonicalUrl)
    : null;
  return {
    url: canonical ?? finalUrl,
    title: meta.title,
    description: meta.description,
    publishedAt: meta.publishedAt,
    body: meta.body,
  };
}

/**
 * Finds livehindustan.com articles reporting the printed story, from web searches (an AI-written
 * Hindi key-fact query and an English headline-style query, since article URLs are English
 * translations of the Hindi headline) and the site's latest-articles sitemap. Every returned URL
 * was opened and confirmed to be a single livehindustan.com article. Only articles the AI judges
 * to be the same story can be picked. "none" is returned only when every search and the sitemap
 * worked; otherwise the error is thrown so the app can say "search unavailable" instead of a
 * misleading "not found".
 */
export async function findOnline(
  story: NewspaperStory,
  deps: FindOnlineDeps,
): Promise<FindOnlineResult> {
  const recentPromise = deps.recent();
  recentPromise.catch(() => undefined);
  const fallback = storyQuery(story);
  const generated = await deps.queries(story).catch(() => null);
  const queries = [
    ...new Set(
      [
        generated?.hindi.trim() || fallback,
        generated?.english.trim() ?? "",
      ].filter(Boolean),
    ),
  ];

  const [recentResult, ...searchResults] = await Promise.allSettled([
    recentPromise,
    ...queries.map((query) => deps.search(query)),
  ]);
  const failed = [recentResult, ...searchResults].find(
    (result) => result.status === "rejected",
  );
  const failure = failed ? failed.reason : null;

  const recentUrls =
    recentResult.status === "fulfilled"
      ? rankSitemapEntries(
          recentResult.value,
          [`${story.headline} ${story.kicker}`, generated?.hindi ?? ""],
          MAX_RECENT_CANDIDATES,
        ).map((entry) => entry.url)
      : [];
  const lists = [
    ...searchResults.map((result) =>
      result.status === "fulfilled" ? result.value.map((hit) => hit.url) : [],
    ),
    recentUrls,
  ];

  // Take the top result of every list first, so one source can't crowd out the others.
  const urls: string[] = [];
  const longest = Math.max(...lists.map((list) => list.length));
  for (let rank = 0; rank < longest && urls.length < MAX_CANDIDATES; rank++) {
    for (const list of lists) {
      const url = list[rank] ? toLiveHindustanArticleUrl(list[rank]) : null;
      if (url && !urls.includes(url) && urls.length < MAX_CANDIDATES)
        urls.push(url);
    }
  }

  const verified = (
    await Promise.all(urls.map((url) => verifyArticle(url, deps.fetchHtml)))
  ).filter((article): article is CandidateArticle => article !== null);
  const articles = verified.filter(
    (article, index) =>
      verified.findIndex((other) => other.url === article.url) === index,
  );
  if (articles.length === 0) {
    if (failure) throw failure;
    return { status: "none", checked: urls.length };
  }

  let assessments: Assessment[] | null = null;
  try {
    assessments = await deps.assess(story, articles);
  } catch (error) {
    console.warn("Online article check failed:", error instanceof Error ? error.message : error);
    assessments = null;
  }

  const candidates: OnlineCandidate[] = [];
  articles.forEach((article, index) => {
    const assessment = assessments?.find((a) => a.index === index);
    if (assessments && (!assessment || assessment.match === "different"))
      return;
    const match: MatchLevel =
      assessment && assessment.match !== "different"
        ? assessment.match
        : "unchecked";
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

  if (candidates.length === 0) {
    if (failure) throw failure;
    return { status: "none", checked: articles.length };
  }
  const { pick, tied, ordered } = pickLatest(candidates);
  return { status: "found", candidates: ordered, pick, tied };
}
