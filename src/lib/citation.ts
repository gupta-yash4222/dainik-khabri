import type { PrintDetails, SelectedSource } from "./types";

export const PRINT_LABEL = "Dainik Jagran, print edition";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Formats a YYYY-MM-DD date as "20 Dec 2026"; any other text is returned unchanged. */
export function formatPrintDate(value: string): string {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value.trim();
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${Number(match[3])} ${month} ${match[1]}` : value.trim();
}

/** Print citation containing only the details she supplied. */
export function printLabel(details: PrintDetails): string {
  const parts = [PRINT_LABEL];
  if (details.edition.trim()) parts.push(details.edition.trim());
  if (details.date.trim()) parts.push(formatPrintDate(details.date));
  if (details.page.trim()) parts.push(`page ${details.page.trim()}`);
  return parts.join(", ");
}

export function sourceLine(source: SelectedSource | null): string | null {
  if (!source) return null;
  if (source.kind === "web") return `Source: Dainik Jagran — ${source.url}`;
  return `Source: ${printLabel(source.details)}`;
}

export function composePost(draft: string, source: SelectedSource | null): string {
  const line = sourceLine(source);
  const text = draft.trim();
  return line ? `${text}\n\n${line}` : text;
}
