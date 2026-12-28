import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessibleInBothThemes } from "../helpers/axe";

const REQUEST = "We need a website for our pottery studio with a contact form. Launch by 30 June 2027. Budget £3,000.";
const dialog = (page: Page) => page.getByRole("dialog", { name: "My checklist" });
async function openList(page: Page) {
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("menuitem", { name: "My checklist" }).click();
  await expect(dialog(page)).toBeVisible();
}

test("my checklist: add a point, analyse, and it is in the review, the questions and the brief", async ({ page }) => {
  await page.goto("/");
  await openList(page);
  const rows = dialog(page).getByRole("list", { name: "My checklist" }).getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await dialog(page).getByRole("button", { name: "Delete: Preferred way to share files?" }).click();
  await expect(rows).toHaveCount(2);
  await dialog(page).getByRole("button", { name: "Add point" }).click();
  await dialog(page).getByLabel("Title").fill("Studio insurance");
  await dialog(page).getByLabel("Question for the client").fill("Do you need us to carry insurance");
  await dialog(page).getByLabel("Section of the brief").selectOption("Budget");
  await dialog(page).getByLabel("Blocks the quote").check();
  await expectAccessibleInBothThemes(page, "my checklist, adding");
  await dialog(page).getByRole("button", { name: "Add", exact: true }).click();
  await expect(rows).toHaveCount(3);
  await page.keyboard.press("Escape");

  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill(REQUEST);
  await page.getByRole("button", { name: "Analyse request" }).click();
  const region = page.getByRole("region", { name: "Review", exact: true });
  const point = region.getByRole("listitem").filter({ hasText: "Studio insurance" });
  await expect(point).toContainText("Your checklist");
  await expect(point).toContainText("Blocks quote");
  // The examples are off until the user switches them on.
  await expect(region.getByText("GST invoice needed?")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Questions to send" })).toContainText("Do you need us to carry insurance?");

  // Switched on over an open review: it follows as soon as the window closes.
  await openList(page);
  await dialog(page).getByRole("switch", { name: "Use: GST invoice needed?" }).click();
  await page.keyboard.press("Escape");
  await expect(region.getByRole("listitem").filter({ hasText: "GST invoice needed?" })).toContainText("Your checklist");

  // Answered from the brief.
  const brief = page.getByRole("tabpanel", { name: "Brief" });
  await brief.getByRole("button", { name: "To be confirmed, fill in: Studio insurance" }).click();
  await page.keyboard.type("Yes, public liability");
  await page.keyboard.press("Enter");
  await expect(brief.getByRole("button", { name: "Yes, public liability (added by you)" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Questions to send" })).not.toContainText("insurance");

  // Kept after a reload, and as a file.
  await page.reload();
  await openList(page);
  await expect(rows).toHaveCount(3);
  const download = page.waitForEvent("download");
  await dialog(page).getByRole("button", { name: "Export" }).click();
  const file = await (await download).path();
  expect(JSON.parse(readFileSync(file, "utf8")).items).toHaveLength(3);
  await dialog(page).getByRole("button", { name: "Delete: Studio insurance" }).click();
  await dialog(page).getByLabel("Checklist file").setInputFiles({ name: "list.json", mimeType: "application/json", buffer: readFileSync(file) });
  await expect(dialog(page).getByText("1 added, 2 already there or over the limit")).toBeVisible();
  await expect(rows).toHaveCount(3);
  await dialog(page).getByLabel("Checklist file").setInputFiles({ name: "list.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(dialog(page).getByText("This is not a checklist exported from BriefReady.")).toBeVisible();
  await expectAccessibleInBothThemes(page, "my checklist");
});
