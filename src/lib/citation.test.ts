import { describe, expect, it } from "vitest";
import { composePost, printLabel } from "./citation";

describe("citations", () => {
  it("builds a print citation from only the supplied details", () => {
    expect(printLabel({ edition: "", date: "", page: "" })).toBe("Dainik Jagran, print edition");
    expect(printLabel({ edition: " Lucknow ", date: "2026-12-05", page: "7" })).toBe(
      "Dainik Jagran, print edition, Lucknow, 5 Dec 2026, page 7",
    );
    expect(printLabel({ edition: "", date: "", page: "12" })).toBe("Dainik Jagran, print edition, page 12");
  });

  it("appends the selected source to the post, or nothing when there is none", () => {
    const url = "https://www.jagran.com/news/story-40475452.html";
    expect(composePost(" खबर \n", { kind: "web", url, title: "t", publishedAt: null })).toBe(
      `खबर\n\nSource: Dainik Jagran — ${url}`,
    );
    expect(
      composePost("खबर", { kind: "print", details: { edition: "Agra", date: "", page: "" }, clipping: "data:" }),
    ).toBe("खबर\n\nSource: Dainik Jagran, print edition, Agra");
    expect(composePost("खबर", null)).toBe("खबर");
  });
});
