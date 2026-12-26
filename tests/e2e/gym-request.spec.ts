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
