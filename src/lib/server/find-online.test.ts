import { describe, expect, it } from "vitest";
import type { NewspaperStory, OnlineCandidate } from "../types";
import { findOnline, pickLatest, type FindOnlineDeps } from "./find-online";

function candidate(
  url: string,
  publishedAt: string | null,
  match: OnlineCandidate["match"] = "same",
): OnlineCandidate {
  return {
    url,
    title: url,
    description: "",
    publishedAt,
    match,
    reason: "",
    discrepancies: [],
  };
}

describe("pickLatest", () => {
  it("picks the newest same-story article", () => {
    const result = pickLatest([
      candidate("old", "2026-12-21T08:00:00+05:30"),
      candidate("related", "2026-12-23T08:00:00+05:30", "related"),
      candidate("new", "2026-12-22T08:00:00+05:30"),
    ]);
    expect(result.pick).toBe("new");
    expect(result.ordered.map((c) => c.url)).toEqual(["new", "old", "related"]);
  });

  it("asks her to choose when the newest ones were published in the same minute", () => {
    const result = pickLatest([
      candidate("a", "2026-12-22T08:00:10+05:30"),
      candidate("b", "2026-12-22T08:00:50+05:30"),
      candidate("c", "2026-12-21T08:00:00+05:30"),
    ]);
    expect(result).toMatchObject({ pick: null, tied: ["a", "b"] });
  });

  it("asks her to choose when no same-story article has a date", () => {
    expect(
      pickLatest([candidate("a", null), candidate("b", null)]),
    ).toMatchObject({ pick: null, tied: ["a", "b"] });
  });

  it("asks her to choose when a same-story article has no date", () => {
    const result = pickLatest([
      candidate("dated", "2026-12-22T08:00:00Z"),
      candidate("undated", null),
    ]);
    expect(result).toMatchObject({ pick: null, tied: ["dated", "undated"] });
  });

  it("never picks an article that is only related", () => {
    expect(
      pickLatest([candidate("r", "2026-12-22T08:00:00Z", "related")]),
    ).toMatchObject({ pick: null, tied: [] });
  });
});

describe("findOnline", () => {
  const story: NewspaperStory = {
    origin: "epaper",
    id: "x",
    city: "delhi",
    date: "2026-12-22",
    page: 1,
    headline: "मेट्रो का नया रूट शुरू",
    kicker: "",
    text: "",
    imageUrl: "",
  };
  const page = (url: string, date: string) => ({
    finalUrl: url,
    html: `<script type="application/ld+json">{"@type":"NewsArticle","headline":"${url}","datePublished":"${date}"}</script>`,
  });
  const A = "https://www.livehindustan.com/ncr/a-201766400000001.html";
  const B = "https://www.livehindustan.com/ncr/b-201766400000002.html";

  function deps(overrides: Partial<FindOnlineDeps> = {}): FindOnlineDeps {
    return {
      queries: async () => ({
        hindi: "मेट्रो नया रूट",
        english: "metro new route",
      }),
      search: async () => [
        { url: A, title: "", snippet: "" },
        { url: "https://example.com/x", title: "", snippet: "" },
      ],
      recent: async () => [
        { url: B, title: "मेट्रो का नया रूट शुरू", keywords: "", publishedAt: null },
      ],
      fetchHtml: async (url) =>
        page(url, url === A ? "2026-12-21T08:00:00Z" : "2026-12-22T08:00:00Z"),
      assess: async (_story, articles) =>
        articles.map((_, index) => ({
          index,
          match: "same" as const,
          reason: "",
          discrepancies: [],
        })),
      ...overrides,
    };
  }

  it("verifies livehindustan articles from both sources and picks the newest", async () => {
    const result = await findOnline(story, deps());
    expect(result).toMatchObject({ status: "found", pick: B });
  });

  it("drops articles the AI judged to be a different story", async () => {
    const result = await findOnline(
      story,
      deps({
        assess: async () => [
          { index: 0, match: "different", reason: "", discrepancies: [] },
        ],
      }),
    );
    expect(result).toEqual({ status: "none", checked: 2 });
  });

  it("searches with both AI queries and gives each source a turn before filling up", async () => {
    const searched: string[] = [];
    const urls = (prefix: string) =>
      Array.from({ length: 10 }, (_, i) => ({
        url: `https://www.livehindustan.com/ncr/${prefix}-20176640000${i}10.html`,
        title: "",
        snippet: "",
      }));
    const fetched: string[] = [];
    await findOnline(
      story,
      deps({
        search: async (query) => {
          searched.push(query);
          return urls(query === "metro new route" ? "en" : "hi");
        },
        fetchHtml: async (url) => {
          fetched.push(url);
          return page(url, "2026-12-21T08:00:00Z");
        },
      }),
    );
    expect(searched).toEqual(["मेट्रो नया रूट", "metro new route"]);
    expect(fetched).toHaveLength(10);
    expect(fetched.slice(0, 3)).toEqual([
      urls("hi")[0].url,
      urls("en")[0].url,
      B,
    ]);
  });

  it("falls back to the headline's words when the AI can't write queries", async () => {
    const searched: string[] = [];
    await findOnline(
      story,
      deps({
        queries: async () => Promise.reject(new Error("ai down")),
        search: async (query) => {
          searched.push(query);
          return [];
        },
      }),
    );
    expect(searched).toEqual(["मेट्रो नया रूट शुरू"]);
  });

  it("reports a search failure instead of 'not found'", async () => {
    await expect(
      findOnline(
        story,
        deps({
          search: async () => Promise.reject(new Error("down")),
          recent: async () => [],
        }),
      ),
    ).rejects.toThrow("down");
  });
});
