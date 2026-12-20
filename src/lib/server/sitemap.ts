import { decodeEntities, toJagranArticleUrl } from "./jagran";

/**
 * Jagran publishes its latest ~2,500 articles (about the last two days) in a Google News sitemap
 * that robots.txt advertises for crawlers. Web search indexes lag behind it by hours or days, so it
 * is the best place to find stories from today's paper.
 */
export const JAGRAN_NEWS_SITEMAP = "https://www.jagran.com/all-news-sitemap.xml";

export interface SitemapEntry {
  url: string;
  title: string;
  keywords: string;
  publishedAt: string | null;
}

function tagText(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  if (!match) return "";
  const raw = match[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
  return decodeEntities(raw).replace(/\s+/g, " ").trim();
}

export function parseNewsSitemap(xml: string): SitemapEntry[] {
  const entries: SitemapEntry[] = [];
  for (const block of xml.split("<url>").slice(1)) {
    const url = toJagranArticleUrl(tagText(block, "loc"));
    const title = tagText(block, "news:title");
    if (!url || !title) continue;
    entries.push({
      url,
      title,
      keywords: tagText(block, "news:keywords"),
      publishedAt: tagText(block, "news:publication_date") || null,
    });
  }
  return entries;
}

const STOPWORDS = new Set(
  (
    "का की के को में से ने पर है हैं था थी थे हो और या भी तो कि यह ये वह वे इस उस इन उन एक लिए " +
    "गया गई गए कर करने किया किए कहा रहा रही रहे जा जो तक साथ बाद अब नहीं ही हुआ हुई हुए होगा होगी " +
    "दिया दी लेकर बताया अपने अपनी अपना कुछ सभी बहुत आज कल वाले वाली news hindi the and of in to for on a"
  ).split(" "),
);

/** Normalises Hindi/English text into comparable word tokens (nukta and chandrabindu folded, light plural stemming). */
export function tokenize(text: string): string[] {
  const words =
    text
      .normalize("NFC")
      .toLowerCase()
      .replace(/\u093C/g, "")
      .replace(/\u0901/g, "\u0902")
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words
    .map((word) => (word.length > 4 ? word.replace(/(ियों|ाओं|ों|ें)$/u, "") : word))
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word));
}

/**
 * Ranks sitemap entries by how many distinctive words (weighted by rarity across the sitemap)
 * their headline and keywords share with the note and search query. Needs at least two shared words.
 */
export function rankSitemapEntries(entries: SitemapEntry[], texts: string[], limit: number): SitemapEntry[] {
  const queryTokens = new Set(texts.flatMap(tokenize));
  if (queryTokens.size === 0) return [];
  const entryTokens = entries.map((entry) => new Set(tokenize(`${entry.title} ${entry.keywords}`)));
  const documentFrequency = new Map<string, number>();
  for (const tokens of entryTokens) {
    for (const token of tokens) {
      if (queryTokens.has(token)) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  const scored: { entry: SitemapEntry; score: number }[] = [];
  entries.forEach((entry, index) => {
    let shared = 0;
    let score = 0;
    for (const token of entryTokens[index]) {
      const df = documentFrequency.get(token);
      if (!df) continue;
      shared += 1;
      score += Math.log(1 + entries.length / df);
    }
    if (shared >= 2) scored.push({ entry, score });
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.entry);
}

const CACHE_MS = 10 * 60 * 1000;
let cache: { at: number; entries: SitemapEntry[] } | null = null;

/** Fetches Jagran's latest-articles sitemap, cached for ten minutes per server instance. */
export async function fetchRecentJagranArticles(userAgent: string): Promise<SitemapEntry[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.entries;
  const response = await fetch(JAGRAN_NEWS_SITEMAP, {
    headers: { "User-Agent": userAgent, Accept: "application/xml,text/xml" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Jagran sitemap HTTP ${response.status}`);
  const entries = parseNewsSitemap(await response.text());
  if (entries.length === 0) throw new Error("Jagran sitemap had no articles");
  cache = { at: Date.now(), entries };
  return entries;
}
