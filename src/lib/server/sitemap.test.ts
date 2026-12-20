import { describe, expect, it } from "vitest";
import { parseNewsSitemap, rankSitemapEntries, type SitemapEntry } from "./sitemap";

describe("parseNewsSitemap", () => {
  it("reads article URLs, Hindi titles, keywords and dates, skipping non-articles", () => {
    const xml = `<?xml version="1.0"?><urlset>
      <url><loc>https://www.jagran.com/haryana/kurukshetra-schools-closed-40475603.html</loc><news:news>
        <news:publication_date>2026-12-20T22:39:30+05:30</news:publication_date>
        <news:title>कल स्कूल में छुट्टी है! हरियाणा में &amp; कुरुक्षेत्र
</news:title><news:keywords>Haryana school holiday, Kurukshetra</news:keywords></news:news></url>
      <url><loc>https://www.jagran.com/news/national-news-hindi.html</loc><news:news><news:title>सूची</news:title></news:news></url>
    </urlset>`;
    expect(parseNewsSitemap(xml)).toEqual([
      {
        url: "https://www.jagran.com/haryana/kurukshetra-schools-closed-40475603.html",
        title: "कल स्कूल में छुट्टी है! हरियाणा में & कुरुक्षेत्र",
        keywords: "Haryana school holiday, Kurukshetra",
        publishedAt: "2026-12-20T22:39:30+05:30",
      },
    ]);
  });
});

describe("rankSitemapEntries", () => {
  const entry = (id: number, title: string, keywords = ""): SitemapEntry => ({
    url: `https://www.jagran.com/news/story-${40475000 + id}.html`,
    title,
    keywords,
    publishedAt: null,
  });
  const entries = [
    entry(1, "भोपाल के शाही कब्रिस्तान में मेट्रो की खुदाई शुरू", "Bhopal Metro, Shahi Qabristan"),
    entry(2, "दिल्ली मेट्रो का किराया बढ़ा"),
    entry(3, "कल स्कूल में छुट्टी है! हरियाणा में अवकाश", "Kurukshetra Geeta Mahotsav, Haryana schools"),
    entry(4, "भोपाल में ठंड बढ़ी"),
  ];

  it("ranks by shared distinctive words across Hindi titles and English keywords", () => {
    expect(rankSitemapEntries(entries, ["भोपाल में क़ब्रिस्तान में मेट्रो की खुदाई"], 4).map((e) => e.title)).toEqual([
      entries[0].title,
    ]);
    expect(
      rankSitemapEntries(entries, ["कुरुक्षेत्र में स्कूल बंद", "Kurukshetra Geeta Mahotsav school holiday"], 4)[0],
    ).toBe(entries[2]);
  });

  it("ignores entries sharing fewer than two words or only stopwords", () => {
    expect(rankSitemapEntries(entries, ["मेट्रो"], 4)).toEqual([]);
    expect(rankSitemapEntries(entries, ["में की है का"], 4)).toEqual([]);
  });
});
