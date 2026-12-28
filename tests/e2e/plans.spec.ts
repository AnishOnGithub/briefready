import { expect, test } from "@playwright/test";
import { analyze } from "@/lib/analyze";
import { fakeProvider, recordedOutput } from "../helpers/ai";
import { aiOn } from "../helpers/page";

const REQUESTS = ["We need a website for a bakery.", "Logo for a coffee roaster please, by May.", "An app to book tennis courts.", "Social media help for our gym."];

test("a new visitor has no daily limit until 31 December 2026, and the switch shows it", async ({ page }) => {
  await page.route("**/api/analyze", async (r) => r.fulfill({ json: await analyze(r.request().postDataJSON(), { provider: fakeProvider(recordedOutput("01-website-vague")) }) }));
  await page.clock.setFixedTime("2026-12-31T18:00:00Z");
  await aiOn(page);
  await page.goto("/");
  const preview = page.getByRole("switch", { name: "Preview access" });
  await expect(preview).toBeChecked();
  await expect(page.getByText("AI reviews: no daily limit")).toBeVisible();
  // More than ten in a row: every one is an AI review.
  for (let i = 1; i <= 11; i++) {
    await page.getByLabel("Client project request").fill(REQUESTS[i % REQUESTS.length]);
    await page.getByRole("button", { name: "Analyse request" }).click();
    await expect(page.getByText(/analysed by fake-model/)).toBeVisible();
    await page.getByRole("button", { name: "Edit request" }).click();
  }
  await expect(page.getByText(/You’ve used today’s/)).toHaveCount(0);

  await page.getByRole("navigation").getByRole("button", { name: "Plans" }).click();
  await expect(page.getByText("Preview access is on for everyone until 31 December 2026.", { exact: false })).toBeVisible();
  await page.keyboard.press("Escape");

  // Switched off, it stays off, and the count was kept all along.
  await preview.click();
  await page.reload();
  await page.getByRole("button", { name: "Edit request" }).click();
  await expect(preview).not.toBeChecked();
  await expect(page.getByText("AI reviews today: 3 of 3")).toBeVisible();
});

test("the daily limit: counted per request, never a wall, lifted by the preview switch", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/analyze", async (r) => {
    calls++;
    await r.fulfill({ json: await analyze(r.request().postDataJSON(), { provider: fakeProvider(recordedOutput("01-website-vague")) }) });
  });
  await page.clock.setFixedTime("2027-01-05T06:00:00Z"); // after the open preview
  await aiOn(page);
  await page.goto("/");
  await expect(page.getByRole("radio", { name: "Full AI review" })).toBeChecked();
  await expect(page.getByText("AI reviews today: 0 of 3")).toBeVisible();

  const analyse = async (text: string) => {
    await page.getByLabel("Client project request").fill(text);
    await page.getByRole("button", { name: "Analyse request" }).click();
    await expect(page.getByRole("region", { name: "Review" })).toBeVisible();
  };
  for (const [i, text] of REQUESTS.slice(0, 3).entries()) {
    await analyse(text);
    await expect(page.getByText(/analysed by fake-model/)).toBeVisible();
    // The same request again is free.
    if (i === 0) {
      await page.getByRole("button", { name: "Re-analyse" }).click();
      await expect(page.getByText(/analysed by fake-model/)).toBeVisible();
    }
    await page.getByRole("button", { name: "Edit request" }).click();
    await expect(page.getByText(`AI reviews today: ${i + 1} of 3`)).toBeVisible();
  }
  expect(calls).toBe(4);
  await expect(page.getByText(/You’ve used today’s 3 AI reviews/)).toBeVisible();

  await analyse(REQUESTS[3]);
  await expect(page.getByText(/Quick check: made by rules/)).toBeVisible();
  expect(calls).toBe(4);

  await page.getByRole("button", { name: "Edit request" }).click();
  await page.getByRole("switch", { name: "Preview access" }).click();
  await expect(page.getByText("AI reviews: no daily limit")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Edit request" }).click();
  await expect(page.getByRole("switch", { name: "Preview access" })).toBeChecked();
  await analyse(REQUESTS[0]);
  await expect(page.getByText(/analysed by fake-model/)).toBeVisible();
});

test("the quick check is remembered, so a private choice stays private", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (r) => r.method() === "POST" && sent.push(r.url()));
  await aiOn(page);
  await page.goto("/");
  await expect(page.getByText(/Google’s Gemini API/)).toBeVisible();
  await page.getByRole("radio", { name: "Quick check" }).click();
  await expect(page.getByText(/your text is not sent anywhere/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Quick check" })).toBeChecked();
  await page.getByLabel("Client project request").fill(REQUESTS[0]);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByRole("region", { name: "Review" })).toBeVisible();
  expect(sent).toEqual([]);
});

test("plans: what each includes, and an upgrade that says payments are not on", async ({ page }) => {
  await page.clock.setFixedTime("2027-01-05T06:00:00Z");
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Plans" }).click();
  const plans = page.getByRole("dialog", { name: "Plans" });
  await expect(plans.getByRole("columnheader")).toHaveCount(3);
  await expect(plans.getByRole("row", { name: /Shared checklists/ })).toContainText("Roadmap");
  await plans.getByRole("button", { name: "Upgrade to Pro" }).click();
  const upgrade = page.getByRole("dialog", { name: "Upgrade to Pro" });
  await expect(upgrade).toContainText("Payments aren’t switched on yet. Pro is free during the preview.");
  await expect(upgrade.getByRole("textbox")).toHaveCount(0);
  await upgrade.getByRole("button", { name: "Turn on Preview access" }).click();
  await expect(plans.getByRole("switch", { name: "Preview access" })).toBeChecked();
});
