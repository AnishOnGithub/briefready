import { expect, test, type Page } from "@playwright/test";
import { expectAccessibleInBothThemes } from "../helpers/axe";

const POTTERY = "We need a website for our pottery studio with a contact form. Launch by 30 June 2027. Budget £3,000. Write to mina@example.com.";
const DOGS = "We need a mobile app for our dog walkers: owners can book a walk and pay in the app. Budget £9,000.";

async function analyse(page: Page, text: string) {
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill(text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByRole("region", { name: "Brief readiness" })).toBeVisible();
}
const panel = (page: Page) => page.getByRole("dialog", { name: "Recent reviews" });
const rows = (page: Page) => panel(page).getByRole("list", { name: "Saved reviews" }).getByRole("listitem");
const stored = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("briefready:review:")).length);
async function toggle(page: Page) {
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Keep my reviews on this device" }).click();
  await expect(panel(page)).toBeVisible();
}

test("recent reviews: save, reload, reopen, edit, rename and delete", async ({ page, context }) => {
  await page.goto("/");
  await analyse(page, POTTERY);
  expect(await stored(page)).toBe(0);

  await toggle(page);
  await expect(panel(page).getByText("Saved only in this browser. Anyone using this device can see them. Turn off or delete anytime.")).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("On screen");
  await expectAccessibleInBothThemes(page, "recent reviews");
  await page.keyboard.press("Escape");
  // An edit is saved as it is made.
  await page.getByLabel("Label for: Contact form").selectOption("unclear");

  // Another client's request is a review of its own.
  await page.getByRole("button", { name: "Clear everything" }).click();
  await expect(page.getByText("Cleared from this tab. It stays in Recent reviews", { exact: true })).toBeVisible();
  await analyse(page, DOGS);
  await page.getByRole("button", { name: "Edit request" }).click();
  await page.getByLabel("Client project request").fill(POTTERY.replace("pottery", "photo"));
  await page.close();

  // A new tab: the session is gone, the reviews are not.
  const later = await context.newPage();
  await later.goto("/");
  await expect(later.getByLabel("Client project request")).toHaveValue("");
  await later.getByRole("button", { name: "Recent reviews" }).click();
  await expect(rows(later)).toHaveCount(2);
  await expect(rows(later).first()).toContainText("Mobile app");
  const pottery = rows(later).filter({ hasText: "Website" });
  await pottery.getByRole("button", { name: /^Rename/ }).click();
  await later.getByRole("textbox", { name: /^New name for/ }).fill("Mina’s studio");
  await later.keyboard.press("Enter");
  await later.getByRole("button", { name: "Open: Mina’s studio" }).click();
  await expect(panel(later)).toBeHidden();
  await expect(later.getByLabel("Label for: Contact form")).toHaveValue("unclear");
  await expect(later.locator("#area-source")).toContainText("[email hidden]");
  expect(await later.evaluate(() => JSON.stringify(localStorage))).not.toContain("mina@example.com");

  // Edited, reloaded and opened from the list again.
  await later.getByLabel("Label for: Contact form").selectOption("confirmed");
  await later.reload();
  await later.getByRole("button", { name: "Recent reviews" }).click();
  await later.getByRole("button", { name: /^Open: Mobile app/ }).click();
  await expect(later.locator("#area-source")).toContainText("dog walkers");
  await later.getByRole("button", { name: "Recent reviews" }).click();
  await later.getByRole("button", { name: "Open: Mina’s studio" }).click();
  await expect(later.getByLabel("Label for: Contact form")).toHaveValue("confirmed");

  // Deleted while on screen: it stays on screen and is not saved again.
  await later.getByRole("button", { name: "Recent reviews" }).click();
  await later.getByRole("button", { name: "Delete: Mina’s studio" }).click();
  await expect(rows(later)).toHaveCount(1);
  await later.keyboard.press("Escape");
  await later.getByLabel("Label for: Contact form").selectOption("unclear");
  expect(await stored(later)).toBe(1);

  await later.getByRole("button", { name: "Recent reviews" }).click();
  await later.getByRole("button", { name: "Delete all" }).click();
  await later.getByRole("button", { name: "Yes, delete all" }).click();
  await expect(panel(later).getByText("No saved reviews")).toBeVisible();
  expect(await stored(later)).toBe(0);
});

test("switching it off asks about what is saved", async ({ page }) => {
  await page.goto("/");
  await toggle(page);
  await page.keyboard.press("Escape");
  await analyse(page, POTTERY);
  await toggle(page);
  await expect(panel(page).getByText("Delete the saved review too?")).toBeVisible();
  await expectAccessibleInBothThemes(page, "asked about saved reviews");
  await panel(page).getByRole("button", { name: "Keep it", exact: true }).click();
  await expect(rows(page)).toHaveCount(1);
  await panel(page).getByRole("switch").click();
  await panel(page).getByRole("switch").click();
  await panel(page).getByRole("button", { name: "Delete it", exact: true }).click();
  await expect(panel(page).getByText("No saved reviews")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Label for: Contact form").selectOption("unclear");
  expect(await stored(page)).toBe(0);
});

test("storage blocked or full: said once, and the review carries on", async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage && k.startsWith("briefready:review")) throw new DOMException("full", "QuotaExceededError");
      set.call(this, k, v);
    };
  });
  await page.goto("/");
  await analyse(page, POTTERY);
  await toggle(page);
  await expect(page.getByText("Not saved: this browser’s storage is full or blocked", { exact: true })).toBeVisible();
  await expect(panel(page).getByRole("switch")).not.toBeChecked();
  await expect(panel(page).getByText("storage is full or blocked, so nothing new is saved")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Not saved: this browser’s storage is full or blocked", { exact: true })).toBeHidden();
  await page.getByLabel("Label for: Contact form").selectOption("unclear");
  await expect(page.getByLabel("Label for: Contact form")).toHaveValue("unclear");
  await expect(page.getByText("Not saved: this browser’s storage is full or blocked", { exact: true })).toBeHidden();
});
