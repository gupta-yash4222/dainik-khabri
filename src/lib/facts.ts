const DEVANAGARI_ZERO = 0x0966;

// Common Hindi number words, so "चार डिग्री" in an article matches "4 डिग्री" in a post.
const HINDI_NUMBER_WORDS: Record<string, string> = {
  शून्य: "0",
  एक: "1",
  दो: "2",
  तीन: "3",
  चार: "4",
  पांच: "5",
  पाँच: "5",
  छह: "6",
  छः: "6",
  सात: "7",
  आठ: "8",
  नौ: "9",
  दस: "10",
  ग्यारह: "11",
  बारह: "12",
  तेरह: "13",
  चौदह: "14",
  पंद्रह: "15",
  सोलह: "16",
  सत्रह: "17",
  अठारह: "18",
  उन्नीस: "19",
  बीस: "20",
  पच्चीस: "25",
  तीस: "30",
  चालीस: "40",
  पचास: "50",
  साठ: "60",
  सत्तर: "70",
  अस्सी: "80",
  नब्बे: "90",
  सौ: "100",
};

function toAsciiDigits(text: string): string {
  return text.replace(/[\u0966-\u096F]/g, (digit) => String(digit.charCodeAt(0) - DEVANAGARI_ZERO));
}

/** Numbers written with digits (Devanagari or ASCII), normalised: "1,200" and "१२००" both become "1200". */
export function digitNumbers(text: string): string[] {
  const matches = toAsciiDigits(text).match(/\d+(?:[.,]\d+)*/g) ?? [];
  return matches.map((raw) => {
    const noGrouping = /^\d{1,3}(,\d{2,3})+$/.test(raw) ? raw.replace(/,/g, "") : raw;
    return noGrouping.replace(/^0+(?=\d)/, "");
  });
}

function allNumbers(text: string): Set<string> {
  const found = new Set(digitNumbers(text));
  for (const word of text.split(/[\s,.;:!?।()"'“”‘’-]+/)) {
    const value = HINDI_NUMBER_WORDS[word];
    if (value) found.add(value);
  }
  return found;
}

/**
 * Numbers that the post writes with digits but that appear nowhere in the reference text
 * (as digits or common Hindi number words). A cheap, AI-free guard against changed figures.
 */
export function unsupportedNumbers(post: string, reference: string): string[] {
  const known = allNumbers(reference);
  return [...new Set(digitNumbers(post))].filter((value) => !known.has(value));
}

/** Short stable fingerprint, used to tell whether a check result still matches the current post and source. */
export function fingerprint(...parts: string[]): string {
  let hash = 5381;
  for (const char of parts.join("\u0000")) hash = ((hash << 5) + hash + char.codePointAt(0)!) | 0;
  return (hash >>> 0).toString(36);
}
