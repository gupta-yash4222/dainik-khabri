const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code =
        entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

export function metaContent(html: string, attribute: "property" | "name", key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const keyMatch = tag.match(new RegExp(`${attribute}\\s*=\\s*["']([^"']+)["']`, "i"));
    if (keyMatch?.[1].toLowerCase() !== key.toLowerCase()) continue;
    const content = tag.match(/content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i);
    if (content) return decodeEntities(content[1] ?? content[2] ?? "").trim();
  }
  return null;
}

/** First string value of `key` in the page's JSON-LD (or any inline JSON). */
export function jsonLdString(html: string, key: string): string | null {
  const match = html.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
  if (!match) return null;
  let text = match[1].replace(/[\u0000-\u001F]+/g, " ");
  try {
    text = JSON.parse(`"${text}"`) as string;
  } catch {
    // keep the raw text
  }
  return decodeEntities(text).trim();
}
