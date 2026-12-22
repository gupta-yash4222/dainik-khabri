import { z } from "zod";
import { chatJson } from "@/lib/server/ai";
import { getSearchConfig } from "@/lib/server/config";
import { fetchHtml } from "@/lib/server/fetch-page";
import { findOnline, type Assessment } from "@/lib/server/find-online";
import { apiError, checkPasscode, readBody } from "@/lib/server/http";
import { fetchRecentArticles } from "@/lib/server/livehindustan";
import { ASSESS_SYSTEM, SEARCH_QUERY_SYSTEM } from "@/lib/server/prompts";
import { storySchema } from "@/lib/server/schemas";
import type { NewspaperStory } from "@/lib/types";
import {
  searchLiveHindustan,
  SearchUnavailableError,
} from "@/lib/server/search";

export const maxDuration = 60;

const bodySchema = z.object({ story: storySchema });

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

const queriesSchema = z.object({
  hindi: z.string().default(""),
  english: z.string().default(""),
});

const ASSESS_BODY_CHARS = 1200;
const STORY_CHARS = 3000;

function printedArticle(story: NewspaperStory): string {
  return [
    `Edition date: ${story.date}`,
    `Headline: ${story.headline}`,
    story.kicker ? `Sub-headline: ${story.kicker}` : "",
    `Text: ${story.text.slice(0, STORY_CHARS)}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export async function POST(request: Request) {
  const denied = checkPasscode(request);
  if (denied) return denied;
  const body = await readBody(request, bodySchema);
  if (body instanceof Response) return body;
  const searchConfig = getSearchConfig();

  try {
    const result = await findOnline(body.story, {
      queries: (story) =>
        chatJson(
          queriesSchema,
          [
            { role: "system", content: SEARCH_QUERY_SYSTEM },
            { role: "user", content: printedArticle(story) },
          ],
          { temperature: 0 },
        ),
      search: (query) => searchLiveHindustan(searchConfig, query),
      recent: fetchRecentArticles,
      fetchHtml,
      assess: async (story, articles): Promise<Assessment[]> => {
        const printed = printedArticle(story);
        const list = articles
          .map(
            (a, i) =>
              `[${i}] Headline: ${a.title}\nPublished: ${a.publishedAt ?? "unknown"}\nDescription: ${a.description}` +
              (a.body
                ? `\nArticle start: ${a.body.slice(0, ASSESS_BODY_CHARS)}`
                : ""),
          )
          .join("\n\n");
        const reply = await chatJson(
          assessSchema,
          [
            { role: "system", content: ASSESS_SYSTEM },
            {
              role: "user",
              content: `<printed_article>\n${printed}\n</printed_article>\n\nOnline articles:\n${list}`,
            },
          ],
          { temperature: 0 },
        );
        return reply.assessments;
      },
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof SearchUnavailableError) {
      console.error("Online search unavailable:", error.message);
      return apiError(
        "search_unavailable",
        "Online search is unavailable right now.",
        503,
      );
    }
    console.error(error);
    return apiError(
      "search_unavailable",
      "Online search failed unexpectedly.",
      503,
    );
  }
}
