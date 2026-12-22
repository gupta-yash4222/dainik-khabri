import { describe, expect, it } from "vitest";
import { composePost, printLabel } from "./citation";
import type { NewspaperStory } from "./types";

const story: NewspaperStory = {
  origin: "epaper",
  id: "x_STY_001",
  city: "delhi",
  date: "2026-12-22",
  page: 3,
  headline: "h",
  kicker: "",
  text: "t",
  imageUrl: "https://epaper.livehindustan.com/ep-img/prod/lh-epaper/a_crop.jpg",
};

describe("citations", () => {
  it("names the paper, edition, date and page (when known) of the printed story", () => {
    expect(printLabel(story)).toBe("Hindustan (print), Delhi, 22 Dec 2026, page 3");
    expect(printLabel({ ...story, city: "lucknow-nagar", page: null })).toBe("Hindustan (print), Lucknow city, 22 Dec 2026");
  });

  it("appends the online link, or the print citation when only the clipping is the source", () => {
    const url = "https://www.livehindustan.com/ncr/story-201797923715541.html";
    expect(composePost(" खबर \n", { kind: "web", url, title: "t", publishedAt: null })).toBe(`खबर\n\nSource: Hindustan — ${url}`);
    expect(composePost("खबर", { kind: "print", story })).toBe(
      "खबर\n\nSource: Hindustan (print), Delhi, 22 Dec 2026, page 3 (photo attached)",
    );
    expect(composePost("खबर", null)).toBe("खबर");
  });
});
