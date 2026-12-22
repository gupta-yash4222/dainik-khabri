import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { NewspaperStory } from "../types";

/** One page of an edition: its e-paper ID and the IDs of the stories on it, in reading order. */
export interface ManifestPage {
  pageNumber: number;
  pageId: string;
  storyIds: string[];
}

export interface StoredEdition {
  version: 1;
  city: string;
  date: string;
  savedAt: string;
  /** Epoch milliseconds after which the saved edition is ignored and deleted. */
  expiresAt: number;
  manifest: { pages: ManifestPage[] };
  stories: NewspaperStory[];
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOON_MS = 12 * 60 * 60 * 1000;

/** 12:00 noon India time on the day after `now` (India has no daylight saving). */
export function nextDayNoonIst(now: number): number {
  const istMidnight = Math.floor((now + IST_OFFSET_MS) / DAY_MS) * DAY_MS;
  return istMidnight + DAY_MS + NOON_MS - IST_OFFSET_MS;
}

/** EPAPER_CACHE_DIR, else /tmp on Vercel (the only writable folder there), else .cache/epaper in the project. */
export function editionStoreDir(): string {
  const configured = process.env.EPAPER_CACHE_DIR?.trim();
  if (configured) return configured;
  if (process.env.VERCEL) return path.join(tmpdir(), "dainik-khabari-epaper");
  return path.join(process.cwd(), ".cache", "epaper");
}

function fileName(city: string, date: string): string {
  return `${city}_${date}.json`;
}

function isStoredEdition(value: unknown, city: string, date: string): value is StoredEdition {
  const data = value as Partial<StoredEdition> | null;
  return (
    !!data &&
    data.version === 1 &&
    data.city === city &&
    data.date === date &&
    typeof data.expiresAt === "number" &&
    Array.isArray(data.manifest?.pages) &&
    Array.isArray(data.stories) &&
    data.stories.length > 0
  );
}

/** The saved edition, or null if there is none, it has expired, or it can't be read. */
export async function readEdition(
  city: string,
  date: string,
  dir = editionStoreDir(),
  now = Date.now(),
): Promise<StoredEdition | null> {
  const file = path.join(dir, fileName(city, date));
  let data: unknown;
  try {
    data = JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
  if (!isStoredEdition(data, city, date)) return null;
  if (now >= data.expiresAt) {
    await rm(file, { force: true }).catch(() => undefined);
    return null;
  }
  return data;
}

/** Saves the edition atomically and deletes expired editions. Failures are logged, never thrown. */
export async function writeEdition(edition: StoredEdition, dir = editionStoreDir(), now = Date.now()): Promise<void> {
  try {
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, fileName(edition.city, edition.date));
    const temporary = `${file}.${process.pid}.${now}.tmp`;
    await writeFile(temporary, JSON.stringify(edition));
    await rename(temporary, file);
    await deleteExpired(dir, now);
  } catch (error) {
    console.warn("Could not save the e-paper edition:", error instanceof Error ? error.message : error);
  }
}

async function deleteExpired(dir: string, now: number): Promise<void> {
  for (const name of await readdir(dir)) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(dir, name);
    try {
      const data = JSON.parse(await readFile(file, "utf8")) as Partial<StoredEdition>;
      if (typeof data.expiresAt !== "number" || now >= data.expiresAt) await rm(file, { force: true });
    } catch {
      await rm(file, { force: true }).catch(() => undefined);
    }
  }
}
