const JAGRAN_HOSTS = new Set(["www.jagran.com", "jagran.com"]);
// Paths that jagran.com's robots.txt disallows or that are not single articles.
const EXCLUDED_PREFIXES = ["/search/", "/state/", "/local/", "/detail/", "/english/", "/shayri/"];
const ARTICLE_PATH = /^\/[a-z0-9/-]+-\d{6,}\.html$/i;

/** Returns the canonical https://www.jagran.com article URL, or null if the URL is not an individual article. */
export function toJagranArticleUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!JAGRAN_HOSTS.has(url.hostname.toLowerCase())) return null;
  const path = url.pathname;
  if (!ARTICLE_PATH.test(path)) return null;
  if (path.includes("-undefined-")) return null;
  if (EXCLUDED_PREFIXES.some((prefix) => path.toLowerCase().startsWith(prefix))) return null;
  return `https://www.jagran.com${path}`;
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

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code =
        entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function metaContent(html: string, attribute: "property" | "name", key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const keyMatch = tag.match(new RegExp(`${attribute}\\s*=\\s*["']([^"']+)["']`, "i"));
    if (keyMatch?.[1].toLowerCase() !== key.toLowerCase()) continue;
    const content = tag.match(/content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i);
    if (content) return decodeEntities(content[1] ?? content[2] ?? "").trim();
  }
  return null;
}

function jsonLdString(html: string, key: string): string | null {
  const match = html.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
  if (!match) return null;
  try {
    return (JSON.parse(`"${match[1]}"`) as string).trim();
  } catch {
    return match[1].trim();
  }
}

/** Jagran's articleBody contains raw newlines (invalid JSON), HTML entities and sometimes tags. */
function articleBody(html: string): string {
  const match = html.match(/"articleBody"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (!match) return "";
  let text = match[1].replace(/[\u0000-\u001F]+/g, " ");
  try {
    text = JSON.parse(`"${text}"`) as string;
  } catch {
    // keep the raw text
  }
  return decodeEntities(text.replace(/<[^>]+>/g, " "))
    .replace(/[ \t\u00A0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
    .slice(0, MAX_BODY_CHARS);
}

/** Removes the English slug Jagran appends to Hindi og:title values. */
function cleanTitle(title: string): string {
  const parts = title.split(" - ");
  if (parts.length > 1) {
    const tail = parts[parts.length - 1];
    const head = parts.slice(0, -1).join(" - ");
    if (/^[a-z0-9 ,.'"-]+$/.test(tail) && /[\u0900-\u097F]/.test(head)) return head.trim();
  }
  return title.trim();
}

export function parseArticleMetadata(html: string): ArticleMetadata {
  const canonicalTag = html.match(/<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i)?.[0];
  const canonicalUrl = canonicalTag?.match(/href\s*=\s*["']([^"']+)["']/i)?.[1] ?? null;
  const headline = jsonLdString(html, "headline");
  const ogTitle = metaContent(html, "property", "og:title");
  const description =
    metaContent(html, "property", "og:description") ?? metaContent(html, "name", "description") ?? "";
  const publishedAt =
    jsonLdString(html, "datePublished") ?? metaContent(html, "property", "article:published_time");
  const ogType = metaContent(html, "property", "og:type")?.toLowerCase();
  const isArticle = ogType === "article" || /"@type"\s*:\s*"NewsArticle"/.test(html);

  return {
    canonicalUrl: canonicalUrl ? decodeEntities(canonicalUrl) : null,
    title: headline ? decodeEntities(headline) : cleanTitle(ogTitle ?? ""),
    description,
    publishedAt,
    isArticle,
    body: articleBody(html),
  };
}
