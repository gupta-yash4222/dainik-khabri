import { z } from "zod";
import { chatJson } from "@/lib/server/ai";
import { fetchHtml } from "@/lib/server/fetch-page";
import { aiErrorResponse, apiError, checkPasscode, readBody } from "@/lib/server/http";
import { parseArticleMetadata, toJagranArticleUrl } from "@/lib/server/jagran";
import { verifySystem } from "@/lib/server/prompts";
import { buildVerifyResult } from "@/lib/server/verify";

export const maxDuration = 60;

const MAX_IMAGE_CHARS = 8_000_000;

const bodySchema = z.object({
  post: z.string().trim().min(1).max(5000),
  source: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("note"), note: z.string().trim().min(1).max(5000) }),
    z.object({ kind: z.literal("web"), url: z.string().max(2000) }),
    z.object({
      kind: z.literal("print"),
      clipping: z
        .string()
        .max(MAX_IMAGE_CHARS)
        .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/),
    }),
  ]),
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

async function loadArticle(raw: string): Promise<string | null> {
  const url = toJagranArticleUrl(raw);
  if (!url) return null;
  const page = await fetchHtml(url).catch(() => null);
  if (!page || !toJagranArticleUrl(page.finalUrl)) return null;
  const meta = parseArticleMetadata(page.html);
  if (!meta.isArticle || !(meta.body || meta.description)) return null;
  return [
    `Headline: ${meta.title}`,
    `Published: ${meta.publishedAt ?? "unknown"}`,
    `Summary: ${meta.description}`,
    `Article text:\n${meta.body || "(not available; use the headline and summary)"}`,
  ].join("\n");
}

export async function POST(request: Request) {
  const denied = checkPasscode(request);
  if (denied) return denied;
  const body = await readBody(request, bodySchema);
  if (body instanceof Response) return body;
  const { post, source } = body;
  const postBlock = `<post>\n${post}\n</post>`;

  try {
    if (source.kind === "print") {
      const reply = await chatJson(
        replySchema,
        [
          { role: "system", content: verifySystem("clipping") },
          {
            role: "user",
            content: [
              { type: "text", text: `${postBlock}\n\nThe reference is the newspaper clipping in this image.` },
              { type: "image_url", image_url: { url: source.clipping } },
            ],
          },
        ],
        { vision: true, verify: true, temperature: 0 },
      );
      return Response.json(buildVerifyResult(post, reply, "clipping", null));
    }

    let reference: string;
    if (source.kind === "web") {
      const article = await loadArticle(source.url);
      if (article === null) {
        return apiError("source_unavailable", "The Dainik Jagran article could not be loaded.", 502);
      }
      reference = article;
    } else {
      reference = source.note;
    }
    const against = source.kind === "web" ? "article" : "note";
    const reply = await chatJson(
      replySchema,
      [
        { role: "system", content: verifySystem(against) },
        { role: "user", content: `${postBlock}\n\n<reference>\n${reference}\n</reference>` },
      ],
      { verify: true, temperature: 0 },
    );
    return Response.json(buildVerifyResult(post, reply, against, reference));
  } catch (error) {
    return aiErrorResponse(error);
  }
}
