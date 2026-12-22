import "server-only";

export interface AiConfig {
  apiKey: string;
  baseURL: string | undefined;
  model: string;
  visionModel: string;
  /** Model for fact-checking; a stronger model than the writer catches more. */
  verifyModel: string;
  /** Image-capable model for fact-checking against a newspaper photo. */
  verifyVisionModel: string;
  jsonMode: boolean;
}

export type SearchProvider = "tavily" | "brave";

export interface SearchConfig {
  provider: SearchProvider;
  apiKey: string;
}

function env(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function getAiConfig(): AiConfig | null {
  const apiKey = env("AI_API_KEY");
  const model = env("AI_MODEL");
  if (!apiKey || !model) return null;
  const visionModel = env("AI_VISION_MODEL") ?? model;
  const verifyModel = env("AI_VERIFY_MODEL");
  return {
    apiKey,
    baseURL: env("AI_BASE_URL"),
    model,
    visionModel,
    verifyModel: verifyModel ?? model,
    verifyVisionModel: verifyModel ?? visionModel,
    jsonMode: env("AI_JSON_MODE") !== "off",
  };
}

export function getSearchConfig(): SearchConfig | null {
  const requested = env("SEARCH_PROVIDER");
  const tavily = env("TAVILY_API_KEY");
  const brave = env("BRAVE_API_KEY");
  if (requested === "brave") return brave ? { provider: "brave", apiKey: brave } : null;
  if (requested === "tavily") return tavily ? { provider: "tavily", apiKey: tavily } : null;
  if (tavily) return { provider: "tavily", apiKey: tavily };
  if (brave) return { provider: "brave", apiKey: brave };
  return null;
}

export function getPasscode(): string | undefined {
  return env("APP_PASSCODE");
}
