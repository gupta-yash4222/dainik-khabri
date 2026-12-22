import { rankByOverlap, tokenize } from "./text-match";
import type { NewspaperStory, PhotoReading, StoryCandidate } from "./types";

const MAX_CANDIDATES = 4;

/**
 * Finds the e-paper stories that her newspaper photo shows. The text read from the photo is
 * compared with each story's headline and text; distinctive shared words count most. A story is a
 * "strong" match when it covers most of the photo's distinctive words and clearly beats the next
 * story (thresholds calibrated on a live Delhi edition: real matches score ≥0.86 weighted coverage,
 * other-day stories mostly ≤0.45).
 * Her note is used only when nothing could be read from the photo.
 */
export function matchStories(stories: NewspaperStory[], reading: PhotoReading, note: string): StoryCandidate[] {
  const photoText = `${reading.headline}\n${reading.text}`.trim();
  const queryTexts = photoText ? [photoText] : [note];
  const queryTokenCount = new Set(queryTexts.flatMap(tokenize)).size;
  if (queryTokenCount === 0) return [];

  const ranked = rankByOverlap(stories, (story) => `${story.headline} ${story.kicker} ${story.text}`, queryTexts, {
    limit: MAX_CANDIDATES * 2,
    minShared: Math.min(3, queryTokenCount),
  });
  if (ranked.length === 0) return [];

  // Among near-equal scores, prefer the page number printed in her photo.
  if (reading.page !== null) {
    ranked.sort((a, b) => {
      const close = Math.abs(a.score - b.score) <= 0.1 * Math.max(a.score, b.score);
      if (!close) return b.score - a.score;
      return Number(b.item.page === reading.page) - Number(a.item.page === reading.page);
    });
  }

  const [top, second] = ranked;
  const clearlyAhead = !second || top.score >= 1.5 * second.score;
  const strong = photoText !== "" && clearlyAhead && top.coverage >= 0.6 && top.shared >= 5;

  return ranked.slice(0, MAX_CANDIDATES).map((item, index) => ({
    story: item.item,
    match: index === 0 && strong ? "strong" : "possible",
  }));
}
