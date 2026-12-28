import { expect, test, type Page } from "@playwright/test";
import { analyze } from "@/lib/analyze";
import { loadFixtures } from "@/scripts/fixtures";
import { fakeProvider, recordedOutput } from "../helpers/ai";
import { aiOn } from "../helpers/page";

/** The request from the live-site feedback, in both kinds of review. */
const GYM = loadFixtures().find((f) => f.id === "47-gym-app")!;

async function review(page: Page, kind: "AI review" | "quick check", text = GYM.text) {
  if (kind === "AI review") {
    const result = await analyze({ text }, { provider: fakeProvider(recordedOutput(GYM.id)) });
    await page.route("**/api/analyze", (r) => r.fulfill({ json: result }));
    await aiOn(page);
  }
  await page.goto("/");
  await page.getByLabel("Client project request").fill(text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  const region = page.getByRole("region", { name: "Review" });
  await expect(region).toBeVisible();
  return region;
}

for (const kind of ["AI review", "quick check"] as const) {
  test(`${kind}: every Confirmed and Unclear point shows where it was quoted from`, async ({ page }) => {
    const region = await review(page, kind);
    for (const group of [/^Confirmed/, /^Unclear/]) {
      const rows = region.getByRole("group", { name: group }).getByRole("listitem");
      expect(await rows.count()).toBeGreaterThan(2);
      for (const row of await rows.all()) await expect(row).toContainText(/Quoted from the request: “.+”/);
    }
    for (const quote of ["ASAP", "simple", "book classes", "track their workouts"]) await expect(region.getByText(`Quoted from the request: “${quote}”`)).toBeVisible();
  });
}

test("an Unclear value can be settled from the brief", async ({ page }) => {
  const region = await review(page, "quick check");
  const brief = page.getByRole("tabpanel", { name: "Brief" });
  const budget = brief.getByRole("button", { name: "Unclear, fill in: Budget range: around 3 lakh · to confirm: currency and whether this is the ceiling" });

  // Escape and an empty answer change nothing.
  await budget.click();
  await page.keyboard.type("never mind");
  await page.keyboard.press("Escape");
  await expect(brief.getByRole("textbox", { name: "Budget range" })).toHaveCount(0);
  await expect(budget).toBeFocused();

  // It starts with what the client said.
  await budget.click();
  await expect(brief.getByRole("textbox", { name: "Budget range" })).toHaveValue("around 3 lakh");
  await brief.getByRole("textbox", { name: "Budget range" }).fill("");
  await expect(brief.getByRole("button", { name: "Save: Budget range" })).toBeDisabled();
  await brief.getByRole("textbox", { name: "Budget range" }).fill("₹3 lakh, fixed");
  await page.keyboard.press("Enter");
  await expect(brief.getByRole("button", { name: "₹3 lakh, fixed (added by you)" })).toBeVisible();
  await expect(brief.getByRole("button", { name: /₹3 lakh, fixed/ })).toBeFocused();
  await expect(budget).toHaveCount(0);

  const point = region.getByRole("group", { name: /^Confirmed/ }).getByRole("listitem").filter({ hasText: "Budget range: ₹3 lakh, fixed" });
  await expect(point).toContainText("Added by you");
  await expect(region.getByText(/around 3 lakh/)).toHaveCount(0);
  await expect(brief.getByText(/around 3 lakh/)).toHaveCount(0);
  await page.getByRole("tab", { name: /^Questions/ }).click();
  await expect(page.getByRole("tabpanel", { name: /^Questions/ })).not.toContainText("ceiling");

  // It stays after a refresh, and deleting it brings the open point back.
  await page.reload();
  await expect(point).toBeVisible();
  await page.getByRole("button", { name: "Delete: Budget range: ₹3 lakh, fixed" }).click();
  await expect(region.getByText(/Quoted from the request: “around 3 lakh”/)).toBeVisible();
  await expect(budget).toBeVisible();
});

test("the brief can be filled in on a tablet, where it is a drawer", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 1000 });
  await review(page, "quick check");
  await page.getByRole("button", { name: /^(Outputs|Brief|Open brief|Open outputs)/ }).first().click();
  const drawer = page.getByRole("dialog", { name: "Outputs" });
  await drawer.getByRole("button", { name: "To be confirmed, fill in: Sign-off criteria" }).click();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "To be confirmed, fill in: Sign-off criteria" }).click();
  await page.keyboard.type("Owner signs off");
  await drawer.getByRole("button", { name: "Save: Sign-off criteria" }).click();
  await expect(drawer.getByRole("button", { name: "Owner signs off (added by you)" })).toBeVisible();
});

test("filling in a field fits a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.route("**/api/analyze", (r) => r.abort());
  await page.goto("/");
  await page.getByLabel("Client project request").fill(GYM.text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.getByRole("tab", { name: "Outputs" }).click();
  await page.getByRole("button", { name: /^Unclear, fill in: Budget range/ }).click();
  await expect(page.getByRole("button", { name: "Cancel: Budget range" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
