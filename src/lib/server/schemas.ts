import { z } from "zod";
import { CITY_PATTERN, DATE_PATTERN, isEpaperImageUrl } from "./epaper";

export const MAX_IMAGE_CHARS = 8_000_000;

export const imageDataUrl = z
  .string()
  .max(MAX_IMAGE_CHARS)
  .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/);

const common = {
  city: z.string().regex(CITY_PATTERN),
  date: z.string().regex(DATE_PATTERN),
  page: z.number().int().positive().max(200).nullable(),
  headline: z.string().max(1000),
  kicker: z.string().max(1000),
  text: z.string().max(10_000),
};

export const storySchema = z.discriminatedUnion("origin", [
  z.object({
    origin: z.literal("epaper"),
    id: z.string().min(1).max(300),
    imageUrl: z.string().max(2000).refine(isEpaperImageUrl),
    ...common,
  }),
  z.object({
    origin: z.literal("photo"),
    id: z.literal(""),
    imageUrl: imageDataUrl,
    ...common,
  }),
]);
