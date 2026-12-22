import { describe, expect, it } from "vitest";
import { matchStories } from "./story-match";
import type { NewspaperStory, PhotoReading } from "./types";

function story(id: string, headline: string, text: string, page = 1): NewspaperStory {
  return { origin: "epaper", id, city: "delhi", date: "2026-12-22", page, headline, kicker: "", text, imageUrl: "" };
}

const stories = [
  story("metro", "मेट्रो की नई लाइन पर सफर शुरू", "द्वारका से नोएडा तक मेट्रो की नई लाइन पर सोमवार से यात्री सफर कर सकेंगे। किराया तीस रुपये होगा।"),
  story("school", "सर्दी के कारण स्कूल बंद रहेंगे", "शीतलहर को देखते हुए आठवीं तक के स्कूल शनिवार तक बंद रहेंगे।", 3),
  story("school2", "निजी स्कूलों की फीस पर नई गाइडलाइन", "शिक्षा निदेशालय ने निजी स्कूलों की फीस बढ़ोतरी पर रोक लगाई।", 5),
];

function reading(headline: string, text: string, page: number | null = null): PhotoReading {
  return { isNewspaper: true, headline, text, page };
}

describe("matchStories", () => {
  it("finds the story shown in the photo as a strong match", () => {
    const [top] = matchStories(stories, reading("मेट्रो की नई लाइन पर सफर शुरू", "द्वारका से नोएडा तक यात्री सफर"), "");
    expect(top).toMatchObject({ story: { id: "metro" }, match: "strong" });
  });

  it("uses her note only as a weak hint when nothing could be read from the photo", () => {
    const result = matchStories(stories, reading("", ""), "आज से मेट्रो की नई लाइन पर द्वारका से नोएडा सफर शुरू");
    expect(result[0]).toMatchObject({ story: { id: "metro" }, match: "possible" });
  });

  it("returns nothing when the photo shares too few words with any story", () => {
    expect(matchStories(stories, reading("क्रिकेट मैच में भारत जीता", ""), "")).toEqual([]);
  });
});
