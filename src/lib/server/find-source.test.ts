import { describe, expect, it, vi } from "vitest";
import { findSource, type FindSourceDeps } from "./find-source";

const NOTE = "चित्रकूट में मोहन सरकार की 10वीं कैबिनेट बैठक होगी";

function articleHtml(title: string, canonical?: string) {
  return `${canonical ? `<link rel="canonical" href="${canonical}">` : ""}
    <meta property="og:type" content="Article" />
    <meta property="og:description" content="${title} का विवरण" />
    <script type="application/ld+json">{"@type":"NewsArticle","headline":"${title}","datePublished":"2026-12-20T10:00:00+05:30"}</script>`;
}

function deps(overrides: Partial<FindSourceDeps> = {}): FindSourceDeps {
  return {
    makeQuery: async () => ({ query: "चित्रकूट कैबिनेट बैठक", english: "Chitrakoot cabinet meeting" }),
    search: async () => [],
    recent: async () => [],
    fetchHtml: async () => null,
    assess: async (_, articles) => articles.map((_, index) => ({ index, match: "same", reason: "", discrepancies: [] })),
    ...overrides,
  };
}

describe("findSource", () => {
  it("returns only search results verified as jagran.com articles, using their canonical URLs", async () => {
    const pages: Record<string, string> = {
      "https://www.jagran.com/mp/cabinet-chitrakoot-40475452.html": articleHtml(
        "चित्रकूट में कैबिनेट बैठक",
        "https://www.jagran.com/madhya-pradesh/cabinet-chitrakoot-40475452.html",
      ),
      "https://www.jagran.com/mp/other-meeting-40470001.html": articleHtml("भोपाल में अलग बैठक"),
      "https://www.jagran.com/mp/related-40470002.html": articleHtml("चित्रकूट की तैयारी"),
      "https://www.jagran.com/mp/listing-page-40470003.html": `<meta property="og:type" content="website" />`,
    };
    const fetchHtml = vi.fn(async (url: string) => (pages[url] ? { finalUrl: url, html: pages[url] } : null));

    const result = await findSource(
      NOTE,
      deps({
        search: async () => [
          { url: "https://www.jagran.com/mp/other-meeting-40470001.html", title: "", snippet: "" },
          { url: "https://www.jagran.com/mp/related-40470002.html", title: "", snippet: "" },
          { url: "https://www.jagran.com/mp/cabinet-chitrakoot-40475452.html?utm_source=x", title: "", snippet: "" },
          { url: "https://www.jagran.com/mp/listing-page-40470003.html", title: "", snippet: "" },
          { url: "https://www.jagran.com/search/chitrakoot", title: "", snippet: "" },
          { url: "https://www.bhaskar.com/mp/cabinet-40475452.html", title: "", snippet: "" },
        ],
        fetchHtml,
        assess: async () => [
          { index: 0, match: "different", reason: "अलग शहर", discrepancies: [] },
          { index: 1, match: "related", reason: "शायद", discrepancies: ["तारीख अलग है"] },
          { index: 2, match: "same", reason: "वही बैठक", discrepancies: [] },
        ],
      }),
    );

    expect(fetchHtml).toHaveBeenCalledTimes(4);
    expect(result).toEqual({
      status: "found",
      query: "चित्रकूट कैबिनेट बैठक",
      candidates: [
        expect.objectContaining({
          url: "https://www.jagran.com/madhya-pradesh/cabinet-chitrakoot-40475452.html",
          title: "चित्रकूट में कैबिनेट बैठक",
          match: "same",
          publishedAt: "2026-12-20T10:00:00+05:30",
        }),
        expect.objectContaining({
          url: "https://www.jagran.com/mp/related-40470002.html",
          match: "related",
          discrepancies: ["तारीख अलग है"],
        }),
      ],
    });
  });

  it("reports no match only when both sources worked", async () => {
    await expect(
      findSource(NOTE, deps({ search: async () => [{ url: "https://www.jagran.com/", title: "", snippet: "" }] })),
    ).resolves.toEqual({ status: "none", query: "चित्रकूट कैबिनेट बैठक", checked: 0 });

    await expect(
      findSource(
        NOTE,
        deps({
          search: async () => [{ url: "https://www.jagran.com/mp/story-40475452.html", title: "", snippet: "" }],
          assess: async () => [{ index: 0, match: "different", reason: "", discrepancies: [] }],
          fetchHtml: async (url) => ({ finalUrl: url, html: articleHtml("दूसरी खबर") }),
        }),
      ),
    ).resolves.toMatchObject({ status: "none", checked: 1 });

    await expect(
      findSource(NOTE, deps({ search: async () => Promise.reject(new Error("HTTP 500")) })),
    ).rejects.toThrow("HTTP 500");
    await expect(
      findSource(NOTE, deps({ recent: async () => Promise.reject(new Error("sitemap down")) })),
    ).rejects.toThrow("sitemap down");
  });

  it("finds today's article from Jagran's latest-articles list even when web search fails", async () => {
    const fresh = "https://www.jagran.com/madhya-pradesh/chitrakoot-cabinet-meeting-40475452.html";
    const result = await findSource(
      NOTE,
      deps({
        search: async () => Promise.reject(new Error("quota exhausted")),
        recent: async () => [
          { url: "https://www.jagran.com/bihar/patna-flood-40475001.html", title: "पटना में बाढ़", keywords: "Patna flood", publishedAt: null },
          {
            url: fresh,
            title: "मोहन सरकार की कैबिनेट बैठक आज",
            keywords: "Chitrakoot, cabinet meeting, Mohan Yadav",
            publishedAt: "2026-12-20T09:00:00+05:30",
          },
        ],
        fetchHtml: async (url) => ({ finalUrl: url, html: articleHtml("चित्रकूट में कैबिनेट बैठक") }),
      }),
    );
    expect(result).toMatchObject({ status: "found", candidates: [{ url: fresh, match: "same" }] });
    if (result.status === "found") expect(result.candidates).toHaveLength(1);
  });

  it("drops pages that redirect away from an article", async () => {
    const result = await findSource(
      NOTE,
      deps({
        search: async () => [{ url: "https://www.jagran.com/mp/story-40475452.html", title: "", snippet: "" }],
        fetchHtml: async () => ({ finalUrl: "https://www.jagran.com/", html: articleHtml("मुखपृष्ठ") }),
      }),
    );
    expect(result).toMatchObject({ status: "none" });
  });

  it("still searches and shows unchecked candidates when the AI steps fail", async () => {
    const search = vi.fn(async () => [
      { url: "https://www.jagran.com/mp/story-40475452.html", title: "", snippet: "" },
    ]);
    const result = await findSource(
      NOTE,
      deps({
        makeQuery: async () => Promise.reject(new Error("rate limited")),
        search,
        fetchHtml: async (url) => ({ finalUrl: url, html: articleHtml("चित्रकूट बैठक") }),
        assess: async () => Promise.reject(new Error("rate limited")),
      }),
    );
    expect(search).toHaveBeenCalledWith(NOTE);
    expect(result).toMatchObject({ status: "found", candidates: [{ match: "unchecked" }] });
  });
});
