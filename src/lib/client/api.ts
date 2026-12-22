import type { ApiErrorBody, ApiErrorCode } from "../types";

export type ClientErrorCode = ApiErrorCode | "network";

export class RequestError extends Error {
  constructor(
    public readonly code: ClientErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export async function postJson<T>(path: string, body: unknown, passcode: string | null): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(passcode ? { "x-app-passcode": passcode } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RequestError("network", "Network request failed.");
  }
  const data = (await response.json().catch(() => null)) as (T & Partial<ApiErrorBody>) | null;
  if (!response.ok) {
    const fallback: ClientErrorCode = response.status === 401 ? "unauthorized" : "ai_error";
    throw new RequestError(data?.error?.code ?? fallback, data?.error?.message ?? `HTTP ${response.status}`);
  }
  return data as T;
}

const MESSAGES: Record<ClientErrorCode, string> = {
  network: "इंटरनेट से जुड़ नहीं पा रहे। कनेक्शन जांचकर फिर कोशिश करें।",
  unauthorized: "पासकोड सही नहीं है। दोबारा डालें।",
  bad_request: "यह जानकारी भेजी नहीं जा सकी। फ़ोटो या लिखा हुआ टेक्स्ट जांचें।",
  ai_not_configured: "AI सेवा अभी सेट नहीं है (AI_API_KEY और AI_MODEL)।",
  ai_rate_limited: "AI सेवा की सीमा पूरी हो गई है। थोड़ी देर बाद फिर कोशिश करें।",
  ai_error: "AI से जवाब नहीं मिल सका। फिर कोशिश करें।",
  search_unavailable: "अभी खोज नहीं हो पा रही है।",
  source_unavailable: "लाइव हिंदुस्तान का लेख अभी खुल नहीं पा रहा। थोड़ी देर बाद फिर जांचें।",
  epaper_unavailable: "हिंदुस्तान ई-पेपर अभी खुल नहीं पा रहा। थोड़ी देर बाद फिर कोशिश करें।",
};

export function friendlyMessage(error: unknown): string {
  if (error instanceof RequestError) return MESSAGES[error.code];
  return MESSAGES.ai_error;
}

/** E-paper images are shown through this app's server, which only fetches e-paper article images. */
export function epaperImageSrc(url: string): string {
  return url.startsWith("data:") ? url : `/api/epaper-image?${new URLSearchParams({ url })}`;
}
