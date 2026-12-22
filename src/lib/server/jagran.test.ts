import { describe, expect, it } from "vitest";
import { parseArticleMetadata, toJagranArticleUrl } from "./jagran";

describe("toJagranArticleUrl", () => {
  it("accepts article URLs and strips tracking parameters", () => {
    expect(
      toJagranArticleUrl(
        "https://www.jagran.com/cricket/glenn-phillips-rejects-psl-40475467.html?app=true&utm_source=referral#top",
      ),
    ).toBe("https://www.jagran.com/cricket/glenn-phillips-rejects-psl-40475467.html");
    expect(toJagranArticleUrl("http://jagran.com/news/national-story-40475452.html")).toBe(
      "https://www.jagran.com/news/national-story-40475452.html",
    );
  });

  it.each([
    ["homepage", "https://www.jagran.com/"],
    ["section listing", "https://www.jagran.com/news/national-news-hindi.html"],
    ["search page (robots disallowed)", "https://www.jagran.com/search/chitrakoot-40475452.html"],
    ["state path (robots disallowed)", "https://www.jagran.com/state/up-story-40475452.html"],
    ["undefined slug", "https://www.jagran.com/news/x-undefined-y-40475452.html"],
    ["other host", "https://www.jagran.com.evil.example/news/story-40475452.html"],
    ["other publisher", "https://www.hindustantimes.com/india/story-101734567890.html"],
    ["not a URL", "jagran story 40475452"],
  ])("rejects %s", (_, url) => {
    expect(toJagranArticleUrl(url)).toBeNull();
  });
});

describe("parseArticleMetadata", () => {
  it("prefers the JSON-LD headline and reads canonical URL, description and date", () => {
    const html = `
      <link rel="canonical" href="https://www.jagran.com/cricket/story-40475467.html" data-next-head=""/>
      <meta property="og:title" content="&#x27;मैं गलत लोगों के साथ नहीं&#x27;, फिलिप्स - glenn phillips rejects psl" />
      <meta property="og:description" content="फिलिप्स ने PSL का ऑफर &amp; अनुबंध ठुकराया" />
      <meta property="og:type" content="Article" />
      <script type="application/ld+json">{"@type": "NewsArticle", "headline": "\\"मैं गलत लोगों के साथ नहीं\\", फिलिप्स", "datePublished": "2026-12-20T19:38:00+05:30", "articleBody": "\n \n    जागरण संवाददाता, वेलिंगटन।&nbsp;फिलिप्स ने <b>PSL</b> का \\"ऑफर\\" ठुकराया।\n    \n    अनुबंध 2 साल का था।"}</script>`;
    expect(parseArticleMetadata(html)).toEqual({
      canonicalUrl: "https://www.jagran.com/cricket/story-40475467.html",
      title: '"मैं गलत लोगों के साथ नहीं", फिलिप्स',
      description: "फिलिप्स ने PSL का ऑफर & अनुबंध ठुकराया",
      publishedAt: "2026-12-20T19:38:00+05:30",
      isArticle: true,
      body: 'जागरण संवाददाता, वेलिंगटन। फिलिप्स ने PSL का "ऑफर" ठुकराया। अनुबंध 2 साल का था।',
    });
  });

  it("falls back to og:title without Jagran's English slug and flags non-articles", () => {
    const html = `<meta property="og:title" content="&#x27;चित्रकूट में बैठक&#x27; - mp cabinet meeting chitrakoot" /><meta property="og:type" content="website" />`;
    const meta = parseArticleMetadata(html);
    expect(meta.title).toBe("'चित्रकूट में बैठक'");
    expect(meta.isArticle).toBe(false);
  });
});
