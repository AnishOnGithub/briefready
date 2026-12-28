import { expectAccessibleInBothThemes } from "../helpers/axe";
import { expect, test } from "@playwright/test";
import { aiOn } from "../helpers/page";
import { analyze } from "@/lib/analyze";
import { fakeProvider, recordedOutput } from "../helpers/ai";
import { loadFixtures } from "@/scripts/fixtures";

test("points to check: reason, toggle, and settling one", async ({ page }) => {
  const f = loadFixtures().find((x) => x.id === "10-long-restaurant")!;
  const result = await analyze({ text: f.text }, { provider: fakeProvider(recordedOutput(f.id)) });
  await page.route("**/api/analyze", (r) => r.fulfill({ json: result }));
  await aiOn(page);
  await page.goto("/");
  await page.getByLabel("Client project request").fill(f.text);
  await page.getByRole("button", { name: "Analyse request" }).click();

  const review = page.getByRole("region", { name: "Review" });
  await expect(page.getByRole("button", { name: "2 points to check" })).toBeVisible();
  await page.getByRole("button", { name: "2 points to check" }).click();
  await expect(page.getByLabel("Show points to check first")).toBeChecked();
  await expect(review.getByRole("group", { name: /^Confirmed/ }).getByRole("listitem").first()).toContainText("Check this");

  // The reason shows before anything is pressed: on focus, and on hover.
  const chip = review.getByRole("button", { name: /^Check this: £6,000/ });
  for (const show of [() => chip.focus(), () => chip.hover()]) {
    await page.mouse.move(0, 0);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await show();
    await expect(page.getByRole("tooltip")).toContainText("The rules read “between £6,000 and £8,000” as a clear answer. These flags catch some wrong labels, not all. Read the quote.");
  }
  await expectAccessibleInBothThemes(page, "flag explained");
  await chip.click();
  await expect(page.getByRole("dialog", { name: /Why check/ })).toContainText("The rules read “between £6,000 and £8,000” as a clear answer.");
  await page.getByRole("button", { name: "The label is right" }).click();
  await expect(page.getByRole("button", { name: "1 point to check" })).toBeVisible();

  // Changing the label settles the other one.
  await review.getByLabel(/^Label for: Live a week before/).selectOption("unclear");
  await expect(page.getByRole("button", { name: /to check$/ })).toHaveCount(0);
});
