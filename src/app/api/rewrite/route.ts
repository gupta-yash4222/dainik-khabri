import { z } from "zod";
import { chatJson } from "@/lib/server/ai";
import { aiErrorResponse, checkPasscode, readBody } from "@/lib/server/http";
import { rewriteSystem } from "@/lib/server/prompts";
import type { RewriteResult } from "@/lib/types";

const bodySchema = z.object({
  note: z.string().trim().min(1).max(5000),
  tone: z.string().max(5000).default(""),
});

const replySchema = z.object({
  draft: z.string().trim().min(1),
  flags: z.array(z.string()).default([]),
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
        { role: "system", content: rewriteSystem(body.tone) },
        { role: "user", content: `<note>\n${body.note}\n</note>` },
      ],
      { temperature: 0.5 },
    );
    const result: RewriteResult = { draft: reply.draft, flags: reply.flags };
    return Response.json(result);
  } catch (error) {
    return aiErrorResponse(error);
  }
}
