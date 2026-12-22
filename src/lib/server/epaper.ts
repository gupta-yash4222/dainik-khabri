import type { NewspaperStory } from "../types";
import { nextDayNoonIst, readEdition, writeEdition, type ManifestPage } from "./edition-store";
import { USER_AGENT } from "./fetch-page";
import { decodeEntities } from "./html";

/**
 * Reads the Hindustan e-paper (epaper.livehindustan.com). The edition page's embedded
 * __NEXT_DATA__ JSON is the source of truth for the page list; each page's story regions and each
 * story's text and cropped image come from the same JSON endpoints the e-paper viewer uses.
 * Nothing is guessed: unexpected responses are reported as errors.
 */

const EDITION_ORIGIN = "https://epaper.livehindustan.com";
const DATA_BASE = "https://epaperinhouse.livehindustan.com/be/Home";
const IMAGE_PATH_PREFIX = "/ep-img/prod/lh-epaper/";

export const DEFAULT_CITY = "delhi";
export const CITY_PATTERN = /^[a-z][a-z-]{1,40}$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const STORY_ID_PATTERN = /^[A-Za-z0-9_-]{10,200}_STY_\d{1,4}$/;

export type EpaperErrorKind = "unavailable" | "not_found" | "mismatch" | "unexpected";

export class EpaperError extends Error {
  constructor(
    public readonly kind: EpaperErrorKind,
    message: string,
  ) {
    super(message);
  }
}

export interface EditionPage {
  pageNumber: number;
  pageId: string;
}

export interface Edition {
  city: string;
  date: string;
  pages: EditionPage[];
}

function readNextData(html: string): unknown {
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) {
    throw new EpaperError("unavailable", "The e-paper page has no edition data (possibly an access check or login page).");
  }
  try {
    return JSON.parse(match[1]);
  } catch {
    throw new EpaperError("unexpected", "The e-paper edition data could not be parsed.");
  }
}

/** Parses and validates the edition manifest for the requested city and date. */
export function parseEdition(html: string, city: string, date: string): Edition {
  const data = readNextData(html) as {
    props?: { pageProps?: { notFoundInfo?: unknown; edition?: Record<string, unknown> } };
  };
  const pageProps = data.props?.pageProps;
  const edition = pageProps?.edition as
    | { issueDateIso?: unknown; city?: { slug?: unknown }; totalPages?: unknown; pages?: unknown }
    | undefined;
  if (!pageProps || !edition) throw new EpaperError("unexpected", "The e-paper response has no edition.");
  if (pageProps.notFoundInfo) throw new EpaperError("not_found", `No ${city} edition was found for ${date}.`);
  if (edition.city?.slug !== city) {
    throw new EpaperError("mismatch", `The e-paper returned the "${String(edition.city?.slug)}" edition instead of "${city}".`);
  }
  if (edition.issueDateIso !== date) {
    // The site serves its latest issue when the requested date is not available yet.
    throw new EpaperError("not_found", `The ${city} edition for ${date} is not available (the e-paper returned ${String(edition.issueDateIso)}).`);
  }
  if (!Array.isArray(edition.pages) || edition.pages.length === 0) {
    throw new EpaperError("not_found", `The ${city} edition for ${date} has no pages.`);
  }
  if (edition.pages.length !== edition.totalPages) {
    throw new EpaperError("unexpected", "The e-paper page list does not match its declared page count.");
  }

  const pages: EditionPage[] = [];
  for (const raw of edition.pages as { pageNumber?: unknown; pageId?: unknown }[]) {
    const pageNumber = Number(raw.pageNumber);
    if (!Number.isInteger(pageNumber) || typeof raw.pageId !== "string" || !raw.pageId) {
      throw new EpaperError("unexpected", "An e-paper page entry is missing its number or ID.");
    }
    if (pages.some((page) => page.pageNumber === pageNumber)) {
      throw new EpaperError("unexpected", `The e-paper lists page ${pageNumber} twice.`);
    }
    pages.push({ pageNumber, pageId: raw.pageId });
  }
  pages.sort((a, b) => a.pageNumber - b.pageNumber);
  return { city, date, pages };
}

/** Story IDs on one page, in reading order, from the page's clickable-region list. */
export function parseStoryIds(regions: unknown): string[] {
  if (!Array.isArray(regions)) throw new EpaperError("unexpected", "The e-paper page regions were not a list.");
  const ids: string[] = [];
  for (const region of regions as { ObjectType?: unknown; Storyid?: unknown; ignore?: unknown }[]) {
    if (region.ObjectType !== "Story" || region.ignore === true) continue;
    if (typeof region.Storyid === "string" && STORY_ID_PATTERN.test(region.Storyid) && !ids.includes(region.Storyid)) {
      ids.push(region.Storyid);
    }
  }
  return ids;
}

/** True for cropped-article images hosted by the e-paper. */
export function isEpaperImageUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.hostname === "epaper.livehindustan.com" &&
    url.pathname.startsWith(IMAGE_PATH_PREFIX) &&
    /\.(jpe?g|webp|png)$/i.test(url.pathname)
  );
}

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/p\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\u00A0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

const MAX_TEXT_CHARS = 8000;

interface StoryContentPart {
  Headlines?: { HeadlineText?: unknown }[];
  Body?: unknown;
  SubArticle?: unknown;
}

function collectText(parts: unknown, out: string[]): void {
  if (!Array.isArray(parts)) return;
  for (const part of parts as StoryContentPart[]) {
    for (const headline of part.Headlines ?? []) {
      if (typeof headline.HeadlineText === "string") out.push(headline.HeadlineText);
    }
    if (typeof part.Body === "string") out.push(htmlToText(part.Body));
    collectText(part.SubArticle, out);
  }
}

/** Converts a story-detail response into a story, or null if it has no usable text or image. */
export function parseStoryDetail(detail: unknown, id: string, city: string, date: string): NewspaperStory | null {
  const raw = (Array.isArray(detail) ? detail[0] : detail) as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== "object") return null;
  const headline = typeof raw.headline === "string" ? raw.headline.replace(/\s+/g, " ").trim() : "";
  const kicker = typeof raw.HeadKicker === "string" ? raw.HeadKicker.replace(/\s+/g, " ").trim() : "";

  const parts: string[] = [];
  collectText(raw.StoryContent, parts);
  let text = parts.filter(Boolean).join("\n").trim();
  if (!text && typeof raw.body === "string") text = htmlToText(raw.body);
  text = text.slice(0, MAX_TEXT_CHARS);

  const imageUrl = [raw.filepathstorypic, raw.ImagePath].find(
    (value): value is string => typeof value === "string" && isEpaperImageUrl(value),
  );
  const page = Number(raw.PageNumber);
  if (!imageUrl || (!headline && !text)) return null;
  return {
    origin: "epaper",
    id,
    city,
    date,
    page: Number.isInteger(page) && page > 0 ? page : null,
    headline,
    kicker,
    text,
    imageUrl,
  };
}

async function getJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new EpaperError("unavailable", `E-paper request failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!response.ok) throw new EpaperError("unavailable", `E-paper returned HTTP ${response.status}.`);
  if (!response.headers.get("content-type")?.includes("json")) {
    throw new EpaperError("unavailable", "The e-paper did not return JSON (possibly an access check).");
  }
  return response.json();
}

export async function fetchEdition(city: string, date: string): Promise<Edition> {
  const url = `${EDITION_ORIGIN}/edition/${encodeURIComponent(city)}?${new URLSearchParams({ date, page: "1" })}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html", "Accept-Language": "hi,en;q=0.8" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new EpaperError("unavailable", `E-paper request failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (response.status === 404) throw new EpaperError("not_found", `No ${city} edition was found for ${date}.`);
  if (!response.ok) throw new EpaperError("unavailable", `E-paper returned HTTP ${response.status}.`);
  return parseEdition(await response.text(), city, date);
}

export async function fetchStory(id: string, city: string, date: string): Promise<NewspaperStory | null> {
  if (!STORY_ID_PATTERN.test(id)) return null;
  return parseStoryDetail(await getJson(`${DATA_BASE}/getstorydetail?Storyid=${encodeURIComponent(id)}`), id, city, date);
}

async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await fn(items[index]);
      }
    }),
  );
  return results;
}

const CONCURRENCY = 8;
// An edition with stories that failed to load (network errors) is kept only briefly, in memory.
const INCOMPLETE_CACHE_MS = 5 * 60 * 1000;
const MAX_FAILED_SHARE = 0.1;
const MAX_CACHED_EDITIONS = 6;
const editionCache = new Map<string, { expires: number; stories: Promise<NewspaperStory[]> }>();

const FAILED = Symbol("failed");

async function loadStories(
  city: string,
  date: string,
): Promise<{ stories: NewspaperStory[]; pages: ManifestPage[]; complete: boolean }> {
  const edition = await fetchEdition(city, date);
  const pageIds = await mapLimited(edition.pages, CONCURRENCY, async (page) =>
    parseStoryIds(await getJson(`${DATA_BASE}/getingRectangleObject?pageid=${encodeURIComponent(page.pageId)}`)),
  );
  const ids = [...new Set(pageIds.flat())];
  const load = (id: string) => fetchStory(id, city, date).catch(() => FAILED);
  const results = await mapLimited(ids, CONCURRENCY, load);
  // Retry failed stories once; a story that loaded but has no usable text is not retried.
  const failedIndexes = results.flatMap((result, index) => (result === FAILED ? [index] : []));
  const retried = await mapLimited(failedIndexes, CONCURRENCY, (index) => load(ids[index]));
  failedIndexes.forEach((index, i) => (results[index] = retried[i]));

  const failed = results.filter((result) => result === FAILED).length;
  if (failed > MAX_FAILED_SHARE * ids.length) {
    throw new EpaperError("unavailable", `${failed} of ${ids.length} e-paper stories could not be loaded.`);
  }
  const found = results.filter((story): story is NewspaperStory => story !== null && story !== FAILED);
  if (found.length === 0) throw new EpaperError("unexpected", "No readable stories were found in the edition.");
  const pages = edition.pages.map((page, index) => ({ ...page, storyIds: pageIds[index] }));
  return { stories: found, pages, complete: failed === 0 };
}

/**
 * The edition from the server's saved copy, or loaded from the e-paper and saved until 12:00 noon
 * India time the next day. Returns the stories and when they stop being valid.
 */
async function savedOrLoadedEdition(city: string, date: string): Promise<{ stories: NewspaperStory[]; expires: number }> {
  const saved = await readEdition(city, date);
  if (saved) return { stories: saved.stories, expires: saved.expiresAt };

  const { stories, pages, complete } = await loadStories(city, date);
  const now = Date.now();
  if (!complete) return { stories, expires: now + INCOMPLETE_CACHE_MS };
  const expiresAt = nextDayNoonIst(now);
  await writeEdition({
    version: 1,
    city,
    date,
    savedAt: new Date(now).toISOString(),
    expiresAt,
    manifest: { pages },
    stories,
  });
  return { stories, expires: expiresAt };
}

/**
 * Every story in one edition (about 200 for Delhi). Kept in memory and saved on the server until
 * 12:00 noon India time on the day after it was loaded, so the e-paper is read about once a day.
 */
export function editionStories(city: string, date: string): Promise<NewspaperStory[]> {
  const key = `${city}|${date}`;
  const cached = editionCache.get(key);
  if (cached && Date.now() < cached.expires) return cached.stories;
  const loading = savedOrLoadedEdition(city, date);
  const entry = { expires: Date.now() + INCOMPLETE_CACHE_MS, stories: loading.then((result) => result.stories) };
  editionCache.set(key, entry);
  loading.then(
    (result) => {
      entry.expires = result.expires;
    },
    () => {
      if (editionCache.get(key) === entry) editionCache.delete(key);
    },
  );
  while (editionCache.size > MAX_CACHED_EDITIONS) {
    editionCache.delete(editionCache.keys().next().value as string);
  }
  return entry.stories;
}

/** One story, from the saved edition when there is one, else read from the e-paper. */
export async function editionStory(id: string, city: string, date: string): Promise<NewspaperStory | null> {
  const cached = editionCache.get(`${city}|${date}`);
  const stories =
    cached && Date.now() < cached.expires
      ? await cached.stories.catch(() => null)
      : ((await readEdition(city, date))?.stories ?? null);
  return stories?.find((story) => story.id === id) ?? fetchStory(id, city, date);
}

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

/** Downloads an e-paper article image, checking that it really is an image of a sensible size. */
export async function fetchEpaperImage(url: string): Promise<{ contentType: string; bytes: Uint8Array<ArrayBuffer> }> {
  if (!isEpaperImageUrl(url)) throw new EpaperError("unexpected", "Not an e-paper image URL.");
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "image/*" },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new EpaperError("unavailable", `E-paper image request failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!response.ok) throw new EpaperError("unavailable", `E-paper image returned HTTP ${response.status}.`);
  if (!/^image\/(jpeg|png|webp)$/.test(contentType)) {
    throw new EpaperError("unexpected", `E-paper image had an unexpected type (${contentType || "none"}).`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) {
    throw new EpaperError("unexpected", "E-paper image was empty or too large.");
  }
  return { contentType, bytes };
}

export async function epaperImageDataUrl(url: string): Promise<string> {
  const { contentType, bytes } = await fetchEpaperImage(url);
  return `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`;
}
