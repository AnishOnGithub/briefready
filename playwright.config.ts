import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3200);

/**
 * One end-to-end test of the core workflow. The /api/analyze call is mocked
 * inside the test with page.route, so no API key or network is needed.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    actionTimeout: 10_000,
    // Final states at once: fast and steady. tests/e2e/motion.spec.ts turns motion on.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
        permissions: ["clipboard-read", "clipboard-write"],
      },
    },
  ],
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    // No AI on the real server, whatever .env.local says; tests that need AI mock the call.
    env: { AI_PROVIDER: "gemini", GEMINI_API_KEY: "", ANTHROPIC_API_KEY: "" },
  },
});
