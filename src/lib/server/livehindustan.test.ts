import { describe, expect, it } from "vitest";
import { parseArticleMetadata, parseNewsSitemap, toLiveHindustanArticleUrl } from "./livehindustan";

describe("toLiveHindustanArticleUrl", () => {
  it("canonicalises article URLs and drops query strings", () => {
    expect(toLiveHindustanArticleUrl("http://livehindustan.com/ncr/metro-news-201766400123456.html?utm=x")).toBe(
      "https://www.livehindustan.com/ncr/metro-news-201766400123456.html",
    );
  });

  it("rejects robots-disallowed sections, non-articles and other hosts", () => {
    expect(toLiveHindustanArticleUrl("https://www.livehindustan.com/news/metro-201766400123456.html")).toBeNull();
    expect(toLiveHindustanArticleUrl("https://www.livehindustan.com/web-stories/x-201766400123456.html")).toBeNull();
    expect(toLiveHindustanArticleUrl("https://www.livehindustan.com/ncr")).toBeNull();
    expect(toLiveHindustanArticleUrl("https://www.livehindustan.com.evil.com/ncr/a-201766400123456.html")).toBeNull();
  });
});

describe("parseNewsSitemap", () => {
  it("reads titles and dates and skips non-article URLs", () => {
    const xml = `<urlset>
      <url><loc>https://www.livehindustan.com/ncr/metro-201766400123456.html</loc>
        <news:news><news:publication_date>2026-12-22T08:00:00+05:30</news:publication_date>
        <news:title><![CDATA[मेट्रो &amp; बस]]></news:title></news:news></url>
      <url><loc>https://www.livehindustan.com/news/x-201766400123457.html</loc>
        <news:news><news:title>बाहर</news:title></news:news></url>
    </urlset>`;
    expect(parseNewsSitemap(xml)).toEqual([
      {
        url: "https://www.livehindustan.com/ncr/metro-201766400123456.html",
        title: "मेट्रो & बस",
        keywords: "",
        publishedAt: "2026-12-22T08:00:00+05:30",
      },
    ]);
  });
});

describe("parseArticleMetadata", () => {
  it("reads the NewsArticle JSON-LD", () => {
    const html = `<link rel="canonical" href="https://www.livehindustan.com/ncr/a-201766400123456.html">
      <meta property="og:type" content="Article">
      <script type="application/ld+json">{"@type":"NewsArticle","headline":"शीर्षक","datePublished":"2026-12-22T08:00:00+05:30","articleBody":"<p>पूरा लेख</p>"}</script>`;
    expect(parseArticleMetadata(html)).toMatchObject({
      canonicalUrl: "https://www.livehindustan.com/ncr/a-201766400123456.html",
      title: "शीर्षक",
      publishedAt: "2026-12-22T08:00:00+05:30",
      isArticle: true,
      body: "पूरा लेख",
    });
  });
});
