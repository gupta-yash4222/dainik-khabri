import { rankByOverlap } from "../text-match";
import { USER_AGENT } from "./fetch-page";
import { decodeEntities, jsonLdString, metaContent } from "./html";

const HOSTS = new Set(["www.livehindustan.com", "livehindustan.com"]);
// Sections that robots.txt disallows or that are not single text articles.
const EXCLUDED_PREFIXES = [
  "/news/",
  "/s/",
  "/web-stories",
  "/news-brief/",
  "/home",
  "/cdp/",
  "/mobile/",
  "/jmobile/",
  "/rashi/",
  "/edu/",
  "/brand-post/",
  "/photos/",
  "/videos/",
];
const ARTICLE_PATH = /^\/[a-z0-9-]+(\/[a-z0-9-]+)*-\d{12,}\.html$/;

/** Returns the canonical https://www.livehindustan.com article URL, or null if the URL is not a single article. */
export function toLiveHindustanArticleUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;
  const path = url.pathname.toLowerCase();
  if (!ARTICLE_PATH.test(path)) return null;
  if (EXCLUDED_PREFIXES.some((prefix) => path.startsWith(prefix))) return null;
  return `https://www.livehindustan.com${path}`;
}

export interface ArticleMetadata {
  canonicalUrl: string | null;
  title: string;
  description: string;
  publishedAt: string | null;
  isArticle: boolean;
  /** Full article text from the JSON-LD articleBody ("" if the page has none). */
  body: string;
}

const MAX_BODY_CHARS = 8000;

export function parseArticleMetadata(html: string): ArticleMetadata {
  const canonicalTag = html.match(/<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i)?.[0];
  const canonicalUrl = canonicalTag?.match(/href\s*=\s*["']([^"']+)["']/i)?.[1] ?? null;
  const description =
    metaContent(html, "property", "og:description") ?? metaContent(html, "name", "description") ?? "";
  const ogType = metaContent(html, "property", "og:type")?.toLowerCase();
  const body = (jsonLdString(html, "articleBody") ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t\u00A0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
    .slice(0, MAX_BODY_CHARS);

  return {
    canonicalUrl: canonicalUrl ? decodeEntities(canonicalUrl) : null,
    title: jsonLdString(html, "headline") ?? metaContent(html, "property", "og:title") ?? "",
    description,
    publishedAt: jsonLdString(html, "datePublished") ?? metaContent(html, "property", "article:published_time"),
    isArticle: ogType === "article" || /"@type"\s*:\s*"NewsArticle"/.test(html),
    body,
  };
}

export const NEWS_SITEMAP = "https://www.livehindustan.com/news-sitemap.xml";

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
  for (const block of xml.split(/<url>/).slice(1)) {
    const url = toLiveHindustanArticleUrl(tagText(block, "loc"));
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

/** Sitemap entries whose headline and keywords best match the given texts. */
export function rankSitemapEntries(entries: SitemapEntry[], texts: string[], limit: number): SitemapEntry[] {
  return rankByOverlap(entries, (entry) => `${entry.title} ${entry.keywords}`, texts, { limit, minShared: 2 }).map(
    (ranked) => ranked.item,
  );
}

const CACHE_MS = 10 * 60 * 1000;
let cache: { at: number; entries: SitemapEntry[] } | null = null;

/** livehindustan.com's latest-articles sitemap (about the last four days), cached for ten minutes. */
export async function fetchRecentArticles(): Promise<SitemapEntry[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.entries;
  const response = await fetch(NEWS_SITEMAP, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/xml,text/xml" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`livehindustan.com sitemap HTTP ${response.status}`);
  const entries = parseNewsSitemap(await response.text());
  if (entries.length === 0) throw new Error("livehindustan.com sitemap had no articles");
  cache = { at: Date.now(), entries };
  return entries;
}
