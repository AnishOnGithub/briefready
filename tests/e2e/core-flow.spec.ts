import { expect, test } from "@playwright/test";
import { analyze } from "@/lib/analyze";
import { SAMPLES } from "@/lib/samples";
import type { AnalysisResult } from "@/lib/types";

/**
 * Core workflow: paste → analyse (mocked API) → edit an item → change a label
 * → copy brief → the clipboard holds a brief with "To be confirmed" gaps.
 */
test("paste, analyse, edit, relabel and copy the brief", async ({ page }) => {
  const request = SAMPLES[0].text;

  // The mocked response is produced by the real pipeline (with the recorded
  // demo output for this sample), so it has the exact shape the app expects.
  const result: AnalysisResult = await analyze({ text: request }, { aiConfigured: false });
  result.meta.mode = "full";
  result.meta.notice = undefined;
  result.meta.model = "mocked-model";

  let calls = 0;
  await page.route("**/api/analyze", async (route) => {
    calls++;
    const body = route.request().postDataJSON() as { text: string };
    expect(body.text).toBe(request);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(result) });
  });

  await page.goto("/");

  // 1. Paste and analyse.
  await page.getByLabel("Client project request").fill(request);
  await page.getByRole("button", { name: "Analyse request" }).click();
  expect(calls).toBe(1);
  await expect(page.getByRole("region", { name: "Review" })).toBeVisible();
  await expect(page.getByText(/quotes verified in your request/)).toBeVisible();

  // 2. Edit an item.
  const original = "A website for a small bakery";
  const edited = "A five-page website for a small bakery";
  await page.getByRole("button", { name: `Edit: ${original}` }).click();
  const box = page.getByLabel("Edit point");
  await box.fill(edited);
  await box.press("Enter");
  await expect(page.getByRole("region", { name: "Review" }).getByText(edited, { exact: true })).toBeVisible();

  // 3. Change a label: "Contact form" is no longer confirmed.
  await page.getByLabel("Label for: Contact form").selectOption("unclear");
  await expect(page.getByLabel("Label for: Contact form")).toHaveValue("unclear");
  // The change is visible and can be undone.
  const contactRow = page.locator("li", { has: page.getByLabel("Label for: Contact form") });
  await expect(contactRow.getByText("Changed by you · was confirmed")).toBeVisible();

  // A Missing point the user confirms is marked as theirs in the brief, not the client's.
  await page.getByLabel("Label for: Budget", { exact: true }).selectOption("confirmed");

  // 4. Copy the brief (plain text by default).
  await page.getByRole("button", { name: /Copy brief/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /copied/i }).first()).toBeVisible();

  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard).toContain("To be confirmed");
  expect(clipboard).toContain(edited);
  expect(clipboard).not.toContain(original + "\n");
  expect(clipboard).not.toContain("Contact form");
  expect(clipboard).toContain("Budget (confirmed by you)");

  // Reset puts the point back as the analysis had it.
  await contactRow.getByRole("button", { name: /Reset to the analysis/ }).click();
  await expect(page.getByLabel("Label for: Contact form")).toHaveValue("confirmed");
  await expect(contactRow.getByText(/Changed by you/)).toHaveCount(0);
});
