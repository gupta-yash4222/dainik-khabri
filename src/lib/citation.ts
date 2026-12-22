import { editionName } from "./editions";
import type { NewspaperStory, SelectedSource } from "./types";

export const PAPER = "Hindustan";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Formats a YYYY-MM-DD date as "20 Dec 2026"; any other text is returned unchanged. */
export function formatPrintDate(value: string): string {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value.trim();
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${Number(match[3])} ${month} ${match[1]}` : value.trim();
}

/** "Hindustan (print), Delhi, 22 Dec 2026, page 3" */
export function printLabel(story: Pick<NewspaperStory, "city" | "date" | "page">): string {
  const parts = [`${PAPER} (print)`, editionName(story.city, "en"), formatPrintDate(story.date)];
  if (story.page) parts.push(`page ${story.page}`);
  return parts.join(", ");
}

export function sourceLine(source: SelectedSource | null): string | null {
  if (!source) return null;
  if (source.kind === "web") return `Source: ${PAPER} — ${source.url}`;
  return `Source: ${printLabel(source.story)} (photo attached)`;
}

export function composePost(text: string, source: SelectedSource | null): string {
  const line = sourceLine(source);
  const body = text.trim();
  return line ? `${body}\n\n${line}` : body;
}
