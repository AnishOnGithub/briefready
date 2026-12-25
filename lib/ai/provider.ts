import { apiKey, isGeminiPaidTier, modelName, providerName, type ProviderName } from "../config";
import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import { needsPaidTier } from "./region";
import type { Provider } from "./types";

/** The configured provider, or null when AI is not set up (no key, or an unknown AI_PROVIDER). */
export function getProvider(): Provider | null {
  const name = providerName();
  if (!name) return null;
  const key = apiKey(name);
  if (!key) return null;
  return name === "gemini" ? geminiProvider({ apiKey: key, model: modelName(name) }) : anthropicProvider({ apiKey: key, model: modelName(name) });
}

export interface AiAccess {
  /** The provider this visitor may use, or null for the rule-based review. */
  provider: Provider | null;
  /** Why there is no provider. */
  reason?: "not_configured" | "region";
}

/** Whether this visitor can have an AI review: a key is set, and the provider's terms allow their country. */
export function aiAccess(country?: string | null): AiAccess {
  const provider = getProvider();
  if (!provider) return { provider: null, reason: "not_configured" };
  if (provider.name === "gemini" && !isGeminiPaidTier() && needsPaidTier(country)) return { provider: null, reason: "region" };
  return { provider };
}

export interface Health {
  ok: true;
  aiConfigured: boolean;
  provider: ProviderName | null;
  model: string | null;
  /** Only when Gemini runs on a billed project: Google then does not use the text to improve its products. */
  tier?: "paid";
  /** Only when AI is set up but not offered in this visitor's country. */
  unavailable?: "region";
}

export function health(country?: string | null): Health {
  const provider = getProvider();
  return {
    ok: true,
    aiConfigured: provider !== null,
    provider: providerName(),
    model: provider?.model ?? null,
    ...(provider?.name === "gemini" && isGeminiPaidTier() ? { tier: "paid" as const } : {}),
    ...(aiAccess(country).reason === "region" ? { unavailable: "region" as const } : {}),
  };
}
