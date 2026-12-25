import type { Page } from "@playwright/test";
import type { Health } from "@/lib/ai/provider";

/** Tell the page that this server has an AI, so the full review can be chosen. The review itself is mocked by the test. */
export const aiOn = (page: Page) =>
  page.route("**/api/health", (r) => r.fulfill({ json: { ok: true, aiConfigured: true, provider: "gemini", model: "fake-model" } satisfies Health }));
