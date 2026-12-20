import { z } from "zod";
import { chatJson } from "@/lib/server/ai";
import { aiErrorResponse, checkPasscode, readBody } from "@/lib/server/http";
import { TRANSCRIBE_SYSTEM } from "@/lib/server/prompts";
import type { TranscribeResult } from "@/lib/types";

const MAX_IMAGE_CHARS = 8_000_000;

const bodySchema = z.object({
  image: z
    .string()
    .max(MAX_IMAGE_CHARS)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/),
});

const replySchema = z.object({
  text: z.string().default(""),
  readable: z.boolean().default(true),
  unclear: z.array(z.string()).default([]),
  problem: z.string().nullable().default(null),
});

export async function POST(request: Request) {
  const denied = checkPasscode(request);
  if (denied) return denied;
  const body = await readBody(request, bodySchema);
  if (body instanceof Response) return body;

  try {
    const reply = await chatJson(
      replySchema,
      [
        { role: "system", content: TRANSCRIBE_SYSTEM },
        {
          role: "user",
          content: [
            { type: "text", text: "Transcribe this handwritten note." },
            { type: "image_url", image_url: { url: body.image } },
          ],
        },
      ],
      { vision: true, temperature: 0 },
    );
    const text = reply.text.trim();
    const result: TranscribeResult = {
      text,
      readable: reply.readable && text.length > 0,
      unclear: reply.unclear,
      problem: reply.problem,
    };
    return Response.json(result);
  } catch (error) {
    return aiErrorResponse(error);
  }
}
