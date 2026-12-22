import { EpaperError, fetchEpaperImage, isEpaperImageUrl } from "@/lib/server/epaper";
import { apiError } from "@/lib/server/http";

/**
 * Serves a cropped e-paper article image from this app's own origin, so the browser can show it,
 * add a caption and download it (the e-paper does not allow cross-origin canvas use).
 * Only e-paper article images are fetched.
 */
export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get("url") ?? "";
  if (!isEpaperImageUrl(url)) return apiError("bad_request", "Not an e-paper image URL.", 400);
  try {
    const { contentType, bytes } = await fetchEpaperImage(url);
    return new Response(bytes, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const message = error instanceof EpaperError ? error.message : "E-paper image could not be loaded.";
    return apiError("epaper_unavailable", message, 502);
  }
}
