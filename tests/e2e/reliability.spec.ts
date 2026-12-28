import { expect, test, type Page } from "@playwright/test";
import { AnswerCache } from "@/lib/ai/cache";
import { ProviderError } from "@/lib/ai/types";
import { analyze } from "@/lib/analyze";
import { SAMPLES } from "@/lib/samples";
import { loadFixtures } from "@/scripts/fixtures";
import { fakeProvider, recordedOutput } from "../helpers/ai";
import { aiOn } from "../helpers/page";

const TEXT = SAMPLES[0].text;
type Answer = "ok" | "timeout" | "abort" | { status: number; json: object };

/** The AI server, answering each call with the next of these. Returns how often it was called. */
async function server(page: Page, ...answers: Answer[]) {
  const calls = { n: 0 };
  await aiOn(page);
  await page.route("**/api/analyze", async (r) => {
    const a = answers[Math.min(calls.n++, answers.length - 1)];
    if (a === "abort") return r.abort("internetdisconnected");
    if (typeof a === "object") return r.fulfill(a);
    const provider = fakeProvider(a === "timeout" ? new ProviderError("timeout", undefined, { retryable: false }) : recordedOutput("01-website-vague"));
    await r.fulfill({ json: await analyze(r.request().postDataJSON(), { provider, cache: new AnswerCache() }) });
  });
  return calls;
}
const open = async (page: Page, text = TEXT) => {
  await page.goto("/");
  await page.getByLabel("Client project request").fill(text);
};
const analyse = (page: Page) => page.getByRole("button", { name: "Analyse request" }).click();
const byAi = (page: Page) => page.getByText(/analysed by fake-model/);
const review = (page: Page) => page.getByRole("region", { name: "Review" });

test("empty and blank input cannot be sent, not even with the shortcut", async ({ page }) => {
  const calls = await server(page, "ok");
  for (const text of ["", "  \n\t \n"]) {
    await open(page, text);
    await expect(page.getByRole("button", { name: "Analyse request" })).toBeDisabled();
    await page.keyboard.press("Control+Enter");
    await expect(page.getByLabel("Client project request")).toBeVisible();
  }
  expect(calls.n).toBe(0);
});

test("text over the limit says by how much, and works once shortened", async ({ page }) => {
  await server(page, "ok");
  await open(page, "a".repeat(8_010));
  await expect(page.getByText("This is 10 characters over the limit.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Analyse request" })).toBeDisabled();
  await page.keyboard.press("Control+Enter");
  await expect(review(page)).toHaveCount(0);
  await page.getByLabel("Client project request").fill(TEXT);
  await analyse(page);
  await expect(byAi(page)).toBeVisible();
});

test("a conversation of 41 messages is explained; 40 are reviewed", async ({ page }) => {
  const lines = Array.from({ length: 41 }, (_, i) => `[12/01/2027, 10:${String(i).padStart(2, "0")}] ${i % 2 ? "Me" : "Asha"}: ${i ? `note ${i}` : "We need a website with a blog"}`);
  await page.goto("/");
  await page.getByRole("radio", { name: /Conversation/ }).click();
  const box = page.getByLabel("Conversation with the client");
  await box.fill(lines.join("\n"));
  await expect(page.getByText(/This conversation has 41 messages. The limit is 40/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Analyse conversation" })).toBeDisabled();
  await box.fill(lines.slice(0, 40).join("\n"));
  await page.getByRole("button", { name: "Analyse conversation" }).click();
  await expect(page.getByLabel("Label for: Blog")).toHaveValue("confirmed");
});

for (const [name, bad, title] of [
  ["a server error", { status: 500, json: { error: { code: "internal_error", message: "x" } } }, "The server hit a problem"],
  ["our own rate limit", { status: 429, json: { error: { code: "rate_limited", message: "Too many requests. Please wait 20 seconds and try again." } } }, "Too many analyses in a row"],
] as const) {
  test(`${name}: a clear message, and Retry recovers`, async ({ page }) => {
    const calls = await server(page, bad, "ok");
    await open(page);
    await analyse(page);
    await expect(page.getByRole("alert").filter({ hasText: title })).toBeVisible();
    await expect(page.getByLabel("Client project request")).toHaveValue(TEXT);
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(byAi(page)).toBeVisible();
    expect(calls.n).toBe(2);
  });
}

test("the AI times out: the rule-based review shows, and Retry brings the AI review", async ({ page }) => {
  await server(page, "timeout", "ok");
  await open(page);
  await analyse(page);
  await expect(review(page)).toBeVisible();
  await expect(page.getByLabel("Label for: Budget", { exact: true })).toHaveValue("missing");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(byAi(page)).toBeVisible();
});

test("offline mid-request: say so, keep the text, recover by Retry or finish with the quick check", async ({ page, context }) => {
  await server(page, "abort", "abort", "ok");
  await open(page);
  await analyse(page);
  await expect(page.getByRole("alert").filter({ hasText: "Could not reach the server" })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "You appear to be offline" })).toBeVisible();

  await page.getByRole("button", { name: "Use the quick check" }).click();
  await expect(page.getByText(/Quick check: made by rules in your browser/)).toBeVisible();

  await context.setOffline(false);
  await page.getByRole("button", { name: "Re-analyse" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not reach the server" })).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(byAi(page)).toBeVisible();
});

test("pressing Analyse twice quickly sends one request", async ({ page }) => {
  const calls = await server(page, "ok");
  await open(page);
  await page.getByRole("button", { name: "Analyse request" }).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(byAi(page)).toBeVisible();
  await expect(review(page)).toHaveCount(1);
  expect(calls.n).toBe(1);
});

test("text pasted before the page has finished loading is kept", async ({ page }) => {
  await page.route(/\.js(\?|$)/, async (r) => {
    await new Promise((done) => setTimeout(done, 800));
    await r.continue().catch(() => {});
  });
  await page.goto("/", { waitUntil: "commit" });
  await page.getByLabel("Client project request").fill(TEXT);
  await expect(page.locator("#char-count")).toHaveText(`${TEXT.length} / 8,000`);
  await expect(page.getByLabel("Client project request")).toHaveValue(TEXT);
  await expect(page.getByRole("button", { name: "Analyse request" })).toBeEnabled();
});

test("a refresh keeps typed text, a refresh keeps the review, and Clear everything removes both", async ({ page }) => {
  await server(page, "ok");
  await open(page);
  await expect(page.locator("#char-count")).toHaveText(`${TEXT.length} / 8,000`); // the page has loaded and read it
  await page.reload();
  await expect(page.getByLabel("Client project request")).toHaveValue(TEXT);
  await analyse(page);
  await page.getByLabel("Label for: Contact form").selectOption("unclear");
  await page.getByRole("textbox", { name: "Client reply" }).fill("half a reply");
  await page.reload();
  await expect(page.getByLabel("Label for: Contact form")).toHaveValue("unclear");
  await expect(page.getByRole("textbox", { name: "Client reply" })).toHaveValue("half a reply");

  await page.getByRole("toolbar").getByRole("button", { name: "Mark brief as agreed" }).click();
  await page.getByRole("button", { name: "Clear everything" }).click();
  await expect(page.getByLabel("Client project request")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Back to the last review" })).toHaveCount(0);
  const stored = await page.evaluate(() => Object.values(sessionStorage).join());
  expect(stored).not.toContain("bakery");
  await page.reload();
  await expect(page.getByLabel("Client project request")).toHaveValue("");
});

test("a refresh in the middle of an analysis loses nothing", async ({ page }) => {
  await aiOn(page);
  await page.route("**/api/analyze", () => {}); // never answers
  await open(page);
  await analyse(page);
  await expect(page.getByRole("region", { name: "Analysis progress" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Client project request")).toHaveValue(TEXT);
  await analyse(page);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Client project request")).toHaveValue(TEXT);
});

test("unusual text is shown as text: HTML, emoji, Hindi, one word", async ({ page }) => {
  let dialogs = 0;
  page.on("dialog", (d) => (dialogs++, void d.dismiss()));
  const html = '<p>We need a <b>website</b> with a blog.</p><img src=x onerror="alert(1)"><script>alert(2)</script>';
  for (const text of [html, "Need an app 🚀🔥 budget ₹80,000 👍🏽", "हमें अपनी बेकरी के लिए वेबसाइट चाहिए। बजट ₹50,000 है।", "Logo"]) {
    await page.goto("/");
    if (await page.getByRole("button", { name: "Clear everything" }).isVisible()) await page.getByRole("button", { name: "Clear everything" }).click();
    await page.getByLabel("Client project request").fill(text);
    await analyse(page);
    await expect(page.getByRole("region", { name: "Original request", exact: true })).toContainText(text.slice(0, 40));
    await expect(review(page).getByRole("listitem").first()).toBeVisible();
    await page.getByRole("button", { name: "Clear everything" }).click();
  }
  expect(dialogs).toBe(0);
});

test("the page does not jump while it loads or while a long review opens", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { cls: number };
    w.cls = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => ((e as unknown as { hadRecentInput: boolean }).hadRecentInput ? 0 : (w.cls += (e as unknown as { value: number }).value)))).observe({ type: "layout-shift", buffered: true });
  });
  await open(page, loadFixtures().find((f) => f.id === "10-long-restaurant")!.text);
  await analyse(page);
  await expect(review(page)).toBeVisible();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.05);
});
