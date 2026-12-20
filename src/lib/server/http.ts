import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { z } from "zod";
import type { ApiErrorBody, ApiErrorCode } from "../types";
import { AiError } from "./ai";
import { getPasscode } from "./config";

export function apiError(code: ApiErrorCode, message: string, status: number): Response {
  const body: ApiErrorBody = { error: { code, message } };
  return Response.json(body, { status });
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Returns an error response when APP_PASSCODE is set and the request does not carry it. */
export function checkPasscode(request: Request): Response | null {
  const expected = getPasscode();
  if (!expected) return null;
  const provided = request.headers.get("x-app-passcode") ?? "";
  if (timingSafeEqual(digest(provided), digest(expected))) return null;
  return apiError("unauthorized", "Passcode required.", 401);
}

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return apiError("bad_request", "Request body must be JSON.", 400);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) return apiError("bad_request", "Invalid request.", 400);
  return parsed.data;
}

export function aiErrorResponse(error: unknown): Response {
  if (error instanceof AiError) {
    const status = error.code === "ai_rate_limited" ? 429 : error.code === "ai_not_configured" ? 503 : 502;
    return apiError(error.code, error.message, status);
  }
  console.error(error);
  return apiError("ai_error", "Unexpected server error.", 500);
}
