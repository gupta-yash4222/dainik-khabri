import "server-only";

export const USER_AGENT = "DainikKhabari/0.1 (source check for a personal news digest)";

export async function fetchHtml(url: string): Promise<{ finalUrl: string; html: string } | null> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html", "Accept-Language": "hi,en;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return null;
  return { finalUrl: response.url || url, html: await response.text() };
}
