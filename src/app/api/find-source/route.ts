import { z } from "zod";
import { chatJson } from "@/lib/server/ai";
import { getSearchConfig } from "@/lib/server/config";
import { findSource, type Assessment } from "@/lib/server/find-source";
import { apiError, checkPasscode, readBody } from "@/lib/server/http";
import { ASSESS_SYSTEM, QUERY_SYSTEM } from "@/lib/server/prompts";
import { searchJagran, SearchUnavailableError } from "@/lib/server/search";
import { fetchRecentJagranArticles } from "@/lib/server/sitemap";

export const maxDuration = 60;

const bodySchema = z.object({ note: z.string().trim().min(1).max(5000) });

const querySchema = z.object({
  query: z.string().trim().min(2).max(300),
  english: z.string().trim().max(300).catch(""),
});

const assessSchema = z.object({
  assessments: z.array(
    z.object({
      index: z.number().int(),
      match: z.enum(["same", "related", "different"]),
      reason: z.string().default(""),
      discrepancies: z.array(z.string()).default([]),
    }),
  ),
});

const USER_AGENT = "DainikKhabari/0.1 (source check for a personal news digest)";

async function fetchHtml(url: string) {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html", "Accept-Language": "hi,en;q=0.8" },
    redirect: "follow",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return null;
  return { finalUrl: response.url || url, html: await response.text() };
}

export async function POST(request: Request) {
  const denied = checkPasscode(request);
  if (denied) return denied;
  const body = await readBody(request, bodySchema);
  if (body instanceof Response) return body;
  const searchConfig = getSearchConfig();

  try {
    const result = await findSource(body.note, {
      makeQuery: (note) =>
        chatJson(querySchema, [
          { role: "system", content: QUERY_SYSTEM },
          { role: "user", content: `<note>\n${note}\n</note>` },
        ]),
      search: (query) => searchJagran(searchConfig, query),
      recent: () => fetchRecentJagranArticles(USER_AGENT),
      fetchHtml,
      assess: async (note, articles): Promise<Assessment[]> => {
        const list = articles
          .map(
            (a, i) =>
              `[${i}] Headline: ${a.title}\nPublished: ${a.publishedAt ?? "unknown"}\nDescription: ${a.description}`,
          )
          .join("\n\n");
        const reply = await chatJson(assessSchema, [
          { role: "system", content: ASSESS_SYSTEM },
          { role: "user", content: `<note>\n${note}\n</note>\n\nArticles:\n${list}` },
        ]);
        return reply.assessments;
      },
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof SearchUnavailableError) {
      console.error("Source search unavailable:", error.message);
      return apiError("search_unavailable", "Source search is unavailable right now.", 503);
    }
    console.error(error);
    return apiError("search_unavailable", "Source search failed unexpectedly.", 503);
  }
}
