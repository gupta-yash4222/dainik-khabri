const STOPWORDS = new Set(
  (
    "का की के को में से ने पर है हैं था थी थे हो और या भी तो कि यह ये वह वे इस उस इन उन एक लिए " +
    "गया गई गए कर करने किया किए कहा रहा रही रहे जा जो तक साथ बाद अब नहीं ही हुआ हुई हुए होगा होगी " +
    "दिया दी लेकर बताया अपने अपनी अपना कुछ सभी बहुत आज कल वाले वाली संवाददाता प्रमुख news hindi the and of in to for on a"
  ).split(" "),
);

/** Normalises Hindi/English text into comparable word tokens (nukta and chandrabindu folded, light plural stemming). */
export function tokenize(text: string): string[] {
  const words =
    text
      .normalize("NFC")
      .toLowerCase()
      .replace(/\u093C/g, "")
      .replace(/\u0901/g, "\u0902")
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return words
    .map((word) => (word.length > 4 ? word.replace(/(ियों|ाओं|ों|ें)$/u, "") : word))
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word));
}

export interface Ranked<T> {
  item: T;
  score: number;
  shared: number;
  /** Share of the query's total word weight that this item covers (0–1). */
  coverage: number;
}

/**
 * Ranks items by the distinctive words (weighted by rarity across all items) they share with the
 * query texts. Items sharing fewer than `minShared` words are dropped.
 */
export function rankByOverlap<T>(
  items: T[],
  itemText: (item: T) => string,
  queryTexts: string[],
  options: { limit: number; minShared: number },
): Ranked<T>[] {
  const queryTokens = new Set(queryTexts.flatMap(tokenize));
  if (queryTokens.size === 0) return [];
  const itemTokens = items.map((item) => new Set(tokenize(itemText(item))));
  const documentFrequency = new Map<string, number>();
  for (const tokens of itemTokens) {
    for (const token of tokens) {
      if (queryTokens.has(token)) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
    }
  }

  const weight = (df: number) => Math.log(1 + items.length / df);
  let maxScore = 0;
  for (const token of queryTokens) maxScore += weight(Math.max(documentFrequency.get(token) ?? 0, 1));

  const ranked: Ranked<T>[] = [];
  items.forEach((item, index) => {
    let shared = 0;
    let score = 0;
    for (const token of itemTokens[index]) {
      const df = documentFrequency.get(token);
      if (!df) continue;
      shared += 1;
      score += weight(df);
    }
    if (shared >= options.minShared) ranked.push({ item, score, shared, coverage: maxScore > 0 ? score / maxScore : 0 });
  });
  return ranked.sort((a, b) => b.score - a.score).slice(0, options.limit);
}
