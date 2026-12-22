import "server-only";
import type { SearchConfig } from "./config";

export interface SearchHit {
  url: string;
  title: string;
  snippet: string;
}

export class SearchUnavailableError extends Error {}

const TIMEOUT_MS = 15_000;

async function searchTavily(apiKey: string, query: string): Promise<SearchHit[]> {
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      // "basic" missed most Hindi stories in testing; "advanced" costs 2 credits instead of 1.
      search_depth: "advanced",
      max_results: 10,
      include_domains: ["livehindustan.com"],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new SearchUnavailableError(`Tavily returned HTTP ${response.status}`);
  const data = (await response.json()) as { results?: { url?: string; title?: string; content?: string }[] };
  return (data.results ?? []).flatMap((r) =>
    r.url ? [{ url: r.url, title: r.title ?? "", snippet: r.content ?? "" }] : [],
  );
}

async function searchBrave(apiKey: string, query: string): Promise<SearchHit[]> {
  const params = new URLSearchParams({ q: `site:livehindustan.com ${query}`, count: "10" });
  const response = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
    headers: { Accept: "application/json", "X-Subscription-Token": apiKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new SearchUnavailableError(`Brave returned HTTP ${response.status}`);
  const data = (await response.json()) as {
    web?: { results?: { url?: string; title?: string; description?: string }[] };
  };
  return (data.web?.results ?? []).flatMap((r) =>
    r.url ? [{ url: r.url, title: r.title ?? "", snippet: r.description ?? "" }] : [],
  );
}

/** Searches livehindustan.com through the configured search API (never through the site's own search pages). */
export async function searchLiveHindustan(config: SearchConfig | null, query: string): Promise<SearchHit[]> {
  if (!config) throw new SearchUnavailableError("No search API key is configured.");
  try {
    return config.provider === "brave"
      ? await searchBrave(config.apiKey, query)
      : await searchTavily(config.apiKey, query);
  } catch (error) {
    if (error instanceof SearchUnavailableError) throw error;
    throw new SearchUnavailableError(error instanceof Error ? error.message : String(error));
  }
}
