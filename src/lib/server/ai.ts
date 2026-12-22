import "server-only";
import OpenAI, { APIError } from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type { z } from "zod";
import { getAiConfig } from "./config";
import { extractJson } from "./json";

export type AiErrorCode = "ai_not_configured" | "ai_rate_limited" | "ai_error";

export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

interface ChatOptions {
  vision?: boolean;
  /** Use the fact-checking model (AI_VERIFY_MODEL). */
  verify?: boolean;
  temperature?: number;
}

/** Calls any OpenAI-compatible Chat Completions endpoint and validates its JSON reply. */
export async function chatJson<T>(
  schema: z.ZodType<T>,
  messages: ChatCompletionMessageParam[],
  options: ChatOptions = {},
): Promise<T> {
  const config = getAiConfig();
  if (!config) {
    throw new AiError("ai_not_configured", "AI_API_KEY and AI_MODEL must be set on the server.");
  }

  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    timeout: 60_000,
    // Free tiers often return short-lived 503 "high demand" errors.
    maxRetries: 2,
  });

  let content: string | null | undefined;
  try {
    const completion = await client.chat.completions.create({
      model: options.verify
        ? options.vision
          ? config.verifyVisionModel
          : config.verifyModel
        : options.vision
          ? config.visionModel
          : config.model,
      messages,
      temperature: options.temperature ?? 0.2,
      ...(config.jsonMode ? { response_format: { type: "json_object" as const } } : {}),
    });
    content = completion.choices[0]?.message?.content;
  } catch (error) {
    if (error instanceof APIError && error.status === 429) {
      throw new AiError("ai_rate_limited", "The AI provider's rate limit was reached.");
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new AiError("ai_error", `AI request failed: ${detail}`);
  }

  const parsed = schema.safeParse(extractJson(content ?? ""));
  if (!parsed.success) {
    throw new AiError("ai_error", "The AI reply was not in the expected format.");
  }
  return parsed.data;
}
