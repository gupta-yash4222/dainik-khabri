import { z } from "zod";
import { editionName } from "@/lib/editions";
import { chatJson } from "@/lib/server/ai";
import { editionStory, epaperImageDataUrl, EpaperError } from "@/lib/server/epaper";
import { fetchHtml } from "@/lib/server/fetch-page";
import { aiErrorResponse, apiError, checkPasscode, readBody } from "@/lib/server/http";
import { parseArticleMetadata, toLiveHindustanArticleUrl } from "@/lib/server/livehindustan";
import { verifySystem } from "@/lib/server/prompts";
import { storySchema } from "@/lib/server/schemas";
import { buildVerifyResult } from "@/lib/server/verify";
import type { NewspaperStory } from "@/lib/types";

export const maxDuration = 60;

const bodySchema = z.object({
  post: z.string().trim().min(1).max(5000),
  story: storySchema,
  onlineUrl: z.string().max(2000).nullable().default(null),
});

const replySchema = z.object({
  claims: z
    .array(
      z.object({
        claim: z.string().trim().min(1),
        status: z.enum(["supported", "contradicted", "missing", "opinion"]),
        explanation: z.string().default(""),
      }),
    )
    .default([]),
  suggestion: z.string().nullable().catch(null).default(null),
});

/** Below this length the printed text is probably only an excerpt, so numbers are not checked against it alone. */
const FULL_TEXT_CHARS = 400;

async function loadOnlineArticle(raw: string): Promise<string | null> {
  const url = toLiveHindustanArticleUrl(raw);
  if (!url) return null;
  const page = await fetchHtml(url).catch(() => null);
  if (!page || !toLiveHindustanArticleUrl(page.finalUrl)) return null;
  const meta = parseArticleMetadata(page.html);
  if (!meta.isArticle || !(meta.body || meta.description)) return null;
  return [
    `Headline: ${meta.title}`,
    `Published: ${meta.publishedAt ?? "unknown"}`,
    `Summary: ${meta.description}`,
    `Article text:\n${meta.body || "(not available; use the headline and summary)"}`,
  ].join("\n");
}

/** The printed story as the server sees it: e-paper stories come from the server's saved edition or the e-paper. */
async function loadPrinted(story: NewspaperStory): Promise<{ story: NewspaperStory; image: string } | null> {
  if (story.origin === "photo") return { story, image: story.imageUrl };
  const fresh = await editionStory(story.id, story.city, story.date).catch(() => null);
  if (!fresh) return null;
  const image = await epaperImageDataUrl(fresh.imageUrl).catch((error: unknown) => {
    if (error instanceof EpaperError) return null;
    throw error;
  });
  return image ? { story: fresh, image } : null;
}

export async function POST(request: Request) {
  const denied = checkPasscode(request);
  if (denied) return denied;
  const body = await readBody(request, bodySchema);
  if (body instanceof Response) return body;
  const { post, onlineUrl } = body;

  const [printed, online] = await Promise.all([
    loadPrinted(body.story),
    onlineUrl ? loadOnlineArticle(onlineUrl) : Promise.resolve(null),
  ]);
  if (!printed) return apiError("epaper_unavailable", "The printed article could not be loaded from the e-paper.", 502);
  if (onlineUrl && online === null) {
    return apiError("source_unavailable", "The livehindustan.com article could not be loaded.", 502);
  }

  const { story } = printed;
  const printedText = [
    `Newspaper: Hindustan, ${editionName(story.city, "en")} edition, ${story.date}${story.page ? `, page ${story.page}` : ""}`,
    `Headline: ${story.headline}`,
    story.kicker ? `Sub-headline: ${story.kicker}` : "",
    `Text${story.origin === "photo" ? " (read from a photo; may be incomplete)" : ""}:\n${story.text}`,
  ]
    .filter(Boolean)
    .join("\n");
  const reference = online
    ? `<printed_article>\n${printedText}\n</printed_article>\n\n<online_article>\n${online}\n</online_article>`
    : `<printed_article>\n${printedText}\n</printed_article>`;
  const against = online ? "newspaper+online" : "newspaper";
  const printedComplete = story.origin === "epaper" && story.text.length >= FULL_TEXT_CHARS;
  const numberReference = online || printedComplete ? reference : null;

  try {
    const reply = await chatJson(
      replySchema,
      [
        { role: "system", content: verifySystem(against) },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `<post>\n${post}\n</post>\n\n${reference}\n\nThe image is the printed article as it appeared in the newspaper.`,
            },
            { type: "image_url", image_url: { url: printed.image } },
          ],
        },
      ],
      { vision: true, verify: true, temperature: 0 },
    );
    return Response.json(buildVerifyResult(post, reply, against, numberReference));
  } catch (error) {
    return aiErrorResponse(error);
  }
}
