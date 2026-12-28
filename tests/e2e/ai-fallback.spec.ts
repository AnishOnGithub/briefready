import { expect, test, type Page } from "@playwright/test";
import { aiOn } from "../helpers/page";
import { AnswerCache } from "@/lib/ai/cache";
import { ProviderError } from "@/lib/ai/types";
import { analyze } from "@/lib/analyze";
import { SAMPLES } from "@/lib/samples";
import { fakeProvider, recordedOutput } from "../helpers/ai";

const BUSY = "AI is busy right now (free tier limit), showing the rule-based review.";
const good = recordedOutput("01-website-vague");
const limited = new ProviderError("rate_limited", undefined, { retryable: false });

/** Serve the real pipeline with these provider answers, and keep the request bodies. */
async function mock(page: Page, ...answers: unknown[]) {
  const provider = fakeProvider(...answers);
  const bodies: Array<{ text: string; reply?: string }> = [];
  await page.route("**/api/analyze", async (route) => {
    const body = route.request().postDataJSON();
    bodies.push(body);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(await analyze(body, { provider, cache: new AnswerCache() })) });
  });
  return bodies;
}

test("free-tier limit: rule-based review with a banner, and Retry brings the AI review", async ({ page }) => {
  await mock(page, limited, good);
  await aiOn(page);
  await page.goto("/");
  await page.getByLabel("Client project request").fill(SAMPLES[0].text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByText(BUSY)).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText(/analysed by fake-model/)).toBeVisible();
  await expect(page.getByText(BUSY)).toHaveCount(0);
});

test("Retry after a client reply merges the reply again instead of dropping it", async ({ page }) => {
  const bodies = await mock(page, good, limited, good);
  await aiOn(page);
  await page.goto("/");
  await page.getByLabel("Client project request").fill(SAMPLES[0].text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.getByLabel("Client reply").fill("Budget is £2,500.");
  await page.getByRole("button", { name: "Merge reply" }).click();
  await expect(page.getByText(BUSY)).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText(BUSY)).toHaveCount(0);
  // The request leaves a moment after the banner does.
  await expect.poll(() => bodies.map((b) => b.reply)).toEqual([undefined, "Budget is £2,500.", "Budget is £2,500."]);
  await expect(page.getByLabel("Label for: Budget: £2,500")).toHaveValue("confirmed");
});

test("emails and phone numbers are masked by default, before anything leaves the browser", async ({ page }) => {
  const bodies = await mock(page, good);
  await aiOn(page);
  await page.goto("/");
  await expect(page.getByLabel(/Mask emails/)).toBeChecked();
  await page.getByLabel("Client project request").fill("We need a website. Mail sam@example.org or call 98765 43210.");
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByRole("region", { name: "Review" })).toBeVisible();
  expect(bodies[0].text).toBe("We need a website. Mail [email hidden] or call [phone hidden].");
});

test("without AI: the full review is off with the reason, and the quick check sends nothing", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (r) => r.method() === "POST" && sent.push(r.url()));
  await page.goto("/");
  await expect(page.getByText("Rule-based only")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Full AI review" })).toBeDisabled();
  await expect(page.getByText("The AI review is not set up on this server yet.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Quick check" })).toBeChecked();
  await page.getByLabel("Client project request").fill("We need a website.");
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByText(/Quick check: made by rules in your browser/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0);
  expect(sent).toEqual([]);
});
