import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nextDayNoonIst, readEdition, writeEdition, type StoredEdition } from "./edition-store";

const at = (iso: string) => Date.parse(iso);

describe("nextDayNoonIst", () => {
  it("is 12:00 India time on the next calendar day in India", () => {
    expect(nextDayNoonIst(at("2026-12-22T09:00:00+05:30"))).toBe(at("2026-12-23T12:00:00+05:30"));
    expect(nextDayNoonIst(at("2026-12-22T23:59:00+05:30"))).toBe(at("2026-12-23T12:00:00+05:30"));
  });

  it("uses the India date, not the UTC date, just after midnight in India", () => {
    // 00:30 on 23 Dec in India is still 22 Dec in UTC.
    expect(nextDayNoonIst(at("2026-12-23T00:30:00+05:30"))).toBe(at("2026-12-24T12:00:00+05:30"));
  });
});

describe("edition store", () => {
  let dir: string;
  const now = at("2026-12-22T09:00:00+05:30");
  const edition = (date: string, expiresAt: number): StoredEdition => ({
    version: 1,
    city: "delhi",
    date,
    savedAt: new Date(now).toISOString(),
    expiresAt,
    manifest: { pages: [{ pageNumber: 1, pageId: "p1", storyIds: ["s1"] }] },
    stories: [
      {
        origin: "epaper",
        id: "s1",
        city: "delhi",
        date,
        page: 1,
        headline: "खबर",
        kicker: "",
        text: "पाठ",
        imageUrl: "https://epaper.livehindustan.com/ep-img/prod/lh-epaper/s1.jpg",
      },
    ],
  });

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "edition-store-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns a saved edition until it expires, then deletes it", async () => {
    const expiresAt = nextDayNoonIst(now);
    await writeEdition(edition("2026-12-22", expiresAt), dir, now);
    expect(await readEdition("delhi", "2026-12-22", dir, expiresAt - 1)).toMatchObject({
      manifest: { pages: [{ pageId: "p1" }] },
    });
    expect(await readEdition("delhi", "2026-12-22", dir, expiresAt)).toBeNull();
    expect(await readdir(dir)).toEqual([]);
  });

  it("ignores a file saved for a different edition or in an unknown format", async () => {
    await writeFile(path.join(dir, "delhi_2026-12-21.json"), JSON.stringify(edition("2026-12-20", now + 1000)));
    expect(await readEdition("delhi", "2026-12-21", dir, now)).toBeNull();
  });

  it("deletes other expired editions when saving", async () => {
    await writeEdition(edition("2026-12-20", now - 1000), dir, now - 2000);
    await writeEdition(edition("2026-12-22", now + 1000), dir, now);
    expect(await readdir(dir)).toEqual(["delhi_2026-12-22.json"]);
  });
});
