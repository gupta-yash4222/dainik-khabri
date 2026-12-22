/** Hindustan e-paper editions (slugs from the e-paper's own city list). */
export const EDITIONS = [
  { slug: "delhi", name: "दिल्ली", english: "Delhi" },
  { slug: "lucknow", name: "लखनऊ", english: "Lucknow" },
  { slug: "lucknow-nagar", name: "लखनऊ (नगर)", english: "Lucknow city" },
  { slug: "kanpur", name: "कानपुर", english: "Kanpur" },
  { slug: "agra", name: "आगरा", english: "Agra" },
  { slug: "meerut", name: "मेरठ", english: "Meerut" },
  { slug: "prayagraj", name: "प्रयागराज", english: "Prayagraj" },
  { slug: "varanasi", name: "वाराणसी", english: "Varanasi" },
  { slug: "gorakhpur", name: "गोरखपुर", english: "Gorakhpur" },
  { slug: "patna", name: "पटना", english: "Patna" },
  { slug: "patna-nagar", name: "पटना (नगर)", english: "Patna city" },
] as const;

export const DEFAULT_EDITION = "delhi";

export function editionName(slug: string, language: "hi" | "en"): string {
  const edition = EDITIONS.find((item) => item.slug === slug);
  if (!edition) return slug;
  return language === "hi" ? edition.name : edition.english;
}

export function isKnownEdition(slug: string): boolean {
  return EDITIONS.some((item) => item.slug === slug);
}

/** Today's date in India (YYYY-MM-DD), the date printed on today's paper. */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

export function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
