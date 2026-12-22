import { z } from "zod";
import { chatJson } from "@/lib/server/ai";
import { CITY_PATTERN, DATE_PATTERN, EpaperError, editionStories } from "@/lib/server/epaper";
import { aiErrorResponse, checkPasscode, readBody } from "@/lib/server/http";
import { READ_ARTICLE_SYSTEM } from "@/lib/server/prompts";
import { imageDataUrl } from "@/lib/server/schemas";
import { matchStories } from "@/lib/story-match";
import type { MatchStoryResult, PhotoReading } from "@/lib/types";

export const maxDuration = 60;

const bodySchema = z.object({
  image: imageDataUrl,
  city: z.string().regex(CITY_PATTERN),
  date: z.string().regex(DATE_PATTERN),
  note: z.string().max(5000).default(""),
});

const readingSchema = z.object({
  isNewspaper: z.boolean().default(true),
  headline: z.string().catch("").default(""),
  text: z.string().catch("").default(""),
  page: z.number().int().positive().max(200).nullable().catch(null).default(null),
});

export async function POST(request: Request) {
  const denied = checkPasscode(request);
  if (denied) return denied;
  const body = await readBody(request, bodySchema);
  if (body instanceof Response) return body;

  // Load the edition while the photo is being read.
  const storiesPromise = editionStories(body.city, body.date);
  storiesPromise.catch(() => undefined);

  let reading: PhotoReading;
  try {
    const reply = await chatJson(
      readingSchema,
      [
        { role: "system", content: READ_ARTICLE_SYSTEM },
        {
          role: "user",
          content: [
            { type: "text", text: "Read the newspaper article in this photo." },
            { type: "image_url", image_url: { url: body.image } },
          ],
        },
      ],
      { vision: true, temperature: 0 },
    );
    reading = { ...reply, headline: reply.headline.trim(), text: reply.text.trim() };
  } catch (error) {
    return aiErrorResponse(error);
  }

  if (!reading.isNewspaper || (!reading.headline && !reading.text)) {
    const result: MatchStoryResult = { status: "not_newspaper", reading };
    return Response.json(result);
  }

  try {
    const stories = await storiesPromise;
    const candidates = matchStories(stories, reading, body.note);
    const result: MatchStoryResult =
      candidates.length > 0
        ? { status: "found", reading, candidates }
        : { status: "none", reading, checked: stories.length };
    return Response.json(result);
  } catch (error) {
    const epaperError = error instanceof EpaperError ? error : new EpaperError("unavailable", "Unexpected e-paper error.");
    console.error(`E-paper ${epaperError.kind}:`, epaperError.message, error instanceof EpaperError ? "" : error);
    const result: MatchStoryResult = {
      status: "epaper_error",
      reading,
      reason: epaperError.kind === "not_found" ? "not_found" : "unavailable",
      message: epaperError.message,
    };
    return Response.json(result);
  }
}
