/** Server-side settings, read from the environment on every call so a redeploy is all a change needs. */

export const PROVIDERS = ["gemini", "anthropic"] as const;
export type ProviderName = (typeof PROVIDERS)[number];

export const DEFAULT_MODELS: Record<ProviderName, string> = {
  gemini: "gemini-3.5-flash-lite",
  anthropic: "claude-sonnet-5-5",
};

const env = (name: string) => process.env[name]?.trim() || undefined;

/**
 * The provider chosen by AI_PROVIDER (default gemini). null for a value we do not know: the app then
 * stays rule-based rather than sending text to a provider nobody chose.
 */
export function providerName(): ProviderName | null {
  const value = env("AI_PROVIDER")?.toLowerCase() ?? "gemini";
  return PROVIDERS.find((p) => p === value) ?? null;
}

export function apiKey(name: ProviderName): string | undefined {
  return env(name === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY");
}

export function modelName(name: ProviderName): string {
  return env(name === "gemini" ? "GEMINI_MODEL" : "ANTHROPIC_MODEL") ?? DEFAULT_MODELS[name];
}

/** GEMINI_PAID_TIER=true: the key belongs to a Google Cloud project with billing switched on. */
export const isGeminiPaidTier = () => env("GEMINI_PAID_TIER")?.toLowerCase() === "true";
