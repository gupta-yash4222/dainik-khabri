import { z } from "zod";
import { chatJson } from "@/lib/server/ai";
import { aiErrorResponse, checkPasscode, readBody } from "@/lib/server/http";
import { proofreadSystem } from "@/lib/server/prompts";
import { storySchema } from "@/lib/server/schemas";
import { acceptCorrection } from "@/lib/server/proofread";
import type { ProofreadResult } from "@/lib/types";

export const maxDuration = 60;

const bodySchema = z.object({
  post: z.string().trim().min(1).max(5000),
  story: storySchema,
  tone: z.string().max(4000).default(""),
});

const replySchema = z.object({
  corrected: z.string().default(""),
  changes: z
    .array(z.object({ from: z.string().default(""), to: z.string().default(""), why: z.string().default("") }))
    .catch([])
    .default([]),
  better: z.string().nullable().catch(null).default(null),
  betterWhy: z.string().catch("").default(""),
});

const STORY_CHARS = 4000;

export async function POST(request: Request) {
  const denied = checkPasscode(request);
  if (denied) return denied;
  const body = await readBody(request, bodySchema);
  if (body instanceof Response) return body;
  const { post, story, tone } = body;
  const printed = [`Headline: ${story.headline}`, story.kicker ? `Sub-headline: ${story.kicker}` : "", `Text: ${story.text.slice(0, STORY_CHARS)}`]
    .filter(Boolean)
    .join("\n");

  try {
    const reply = await chatJson(
      replySchema,
      [
        { role: "system", content: proofreadSystem(tone) },
        { role: "user", content: `<post>\n${post}\n</post>\n\n<printed_article>\n${printed}\n</printed_article>` },
      ],
      { temperature: 0 },
    );
    const correction = acceptCorrection(post, reply.corrected, reply.changes);
    const better = reply.better?.trim() || null;
    const result: ProofreadResult = {
      ...correction,
      better: better && better !== correction.corrected ? better : null,
      betterWhy: better ? reply.betterWhy.trim() : "",
    };
    return Response.json(result);
  } catch (error) {
    return aiErrorResponse(error);
  }
}
