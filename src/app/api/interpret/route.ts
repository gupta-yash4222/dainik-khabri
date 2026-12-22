import { z } from "zod";
import { chatJson } from "@/lib/server/ai";
import { aiErrorResponse, checkPasscode, readBody } from "@/lib/server/http";
import { INTERPRET_SYSTEM } from "@/lib/server/prompts";
import type { Interpretation } from "@/lib/types";

const bodySchema = z.object({ note: z.string().trim().min(1).max(5000) });

const replySchema = z.object({
  summary: z.string().trim().min(1),
  facts: z
    .array(z.object({ label: z.string().trim().min(1), value: z.string().trim().min(1) }))
    .catch([])
    .default([]),
  unclear: z.array(z.string().trim().min(1)).catch([]).default([]),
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
        { role: "system", content: INTERPRET_SYSTEM },
        { role: "user", content: `<note>\n${body.note}\n</note>` },
      ],
      { temperature: 0 },
    );
    const result: Interpretation = reply;
    return Response.json(result);
  } catch (error) {
    return aiErrorResponse(error);
  }
}
