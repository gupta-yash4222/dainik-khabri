import { describe, expect, it } from "vitest";
import { EpaperError, isEpaperImageUrl, parseEdition, parseStoryDetail, parseStoryIds } from "./epaper";

const IMAGE = "https://epaper.livehindustan.com/ep-img/prod/lh-epaper/2026/12/22/delhi/abc_STY_001_crop.jpg?v=1";

function editionHtml(edition: Record<string, unknown>, notFoundInfo: unknown = null): string {
  const data = { props: { pageProps: { notFoundInfo, edition } } };
  return `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></html>`;
}

const pages = [
  { pageNumber: 2, pageId: "p2" },
  { pageNumber: 1, pageId: "p1" },
];

function errorKind(fn: () => unknown): string | null {
  try {
    fn();
    return null;
  } catch (error) {
    return error instanceof EpaperError ? error.kind : "other";
  }
}

describe("parseEdition", () => {
  const valid = { issueDateIso: "2026-12-22", city: { slug: "delhi" }, totalPages: 2, pages };

  it("returns the pages in order for the requested edition and date", () => {
    expect(parseEdition(editionHtml(valid), "delhi", "2026-12-22").pages.map((page) => page.pageId)).toEqual(["p1", "p2"]);
  });

  it("rejects the latest issue served in place of an unavailable date", () => {
    expect(errorKind(() => parseEdition(editionHtml(valid), "delhi", "2026-12-23"))).toBe("not_found");
  });

  it("rejects an unknown edition, a wrong city and an inconsistent page count", () => {
    expect(errorKind(() => parseEdition(editionHtml(valid, { reason: "x" }), "delhi", "2026-12-22"))).toBe("not_found");
    expect(errorKind(() => parseEdition(editionHtml(valid), "patna", "2026-12-22"))).toBe("mismatch");
    expect(errorKind(() => parseEdition(editionHtml({ ...valid, totalPages: 3 }), "delhi", "2026-12-22"))).toBe("unexpected");
  });

  it("reports a page without edition data (e.g. an access check) as unavailable", () => {
    expect(errorKind(() => parseEdition("<html>Please verify you are human</html>", "delhi", "2026-12-22"))).toBe("unavailable");
  });
});

describe("parseStoryIds", () => {
  it("keeps unique story regions with valid IDs", () => {
    const id = "abcdefghij_STY_001";
    const regions = [
      { ObjectType: "Story", Storyid: id },
      { ObjectType: "Story", Storyid: id },
      { ObjectType: "Ad", Storyid: "abcdefghij_STY_002" },
      { ObjectType: "Story", Storyid: "abcdefghij_STY_003", ignore: true },
      { ObjectType: "Story", Storyid: "../etc/passwd" },
    ];
    expect(parseStoryIds(regions)).toEqual([id]);
  });
});

describe("parseStoryDetail", () => {
  it("reads headline, text and image from the story detail", () => {
    const story = parseStoryDetail(
      [
        {
          headline: " मेट्रो  का नया रूट ",
          HeadKicker: "दिल्ली",
          PageNumber: "3",
          filepathstorypic: IMAGE,
          StoryContent: [{ Headlines: [{ HeadlineText: "उपशीर्षक" }], Body: "<p>पहला &amp; दूसरा</p>" }],
        },
      ],
      "id",
      "delhi",
      "2026-12-22",
    );
    expect(story).toMatchObject({ headline: "मेट्रो का नया रूट", kicker: "दिल्ली", page: 3, imageUrl: IMAGE });
    expect(story?.text).toContain("पहला & दूसरा");
  });

  it("rejects stories whose image is not an e-paper image", () => {
    expect(parseStoryDetail({ headline: "x", filepathstorypic: "https://evil.example/x.jpg" }, "id", "delhi", "2026-12-22")).toBeNull();
  });
});

describe("isEpaperImageUrl", () => {
  it("accepts only https e-paper article images", () => {
    expect(isEpaperImageUrl(IMAGE)).toBe(true);
    expect(isEpaperImageUrl(IMAGE.replace("https:", "http:"))).toBe(false);
    expect(isEpaperImageUrl("https://epaper.livehindustan.com/other/x.jpg")).toBe(false);
    expect(isEpaperImageUrl("https://epaper.livehindustan.com.evil.com/ep-img/prod/lh-epaper/x.jpg")).toBe(false);
  });
});
