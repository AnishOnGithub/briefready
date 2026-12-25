import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { SAMPLES } from "@/lib/samples";

/** No serious or critical accessibility problems on what is on screen now. */
async function expectAccessible(page: Page, where: string) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
}

async function review(page: Page) {
  await page.getByLabel("Client project request").fill(SAMPLES[0].text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByRole("region", { name: "Review" })).toBeVisible();
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`accessibility, ${colorScheme}: every screen, dialog and menu`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    await expect(page.getByText("Rule-based only")).toBeVisible();
    await expectAccessible(page, "start");

    await page.keyboard.press("?");
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
    await expectAccessible(page, "shortcuts");
    await page.keyboard.press("Escape");

    await review(page);
    await expectAccessible(page, "review by status");
    await page.getByRole("radio", { name: "By topic" }).click();
    for (const tab of ["Checklist", /Questions/, "Versions", "Alerts"]) {
      await page.getByRole("tab", { name: tab }).click();
      await expectAccessible(page, `review by topic, ${tab}`);
    }
    await page.getByRole("button", { name: "Export" }).click();
    await expect(page.getByRole("menuitem", { name: "Download .md" })).toBeVisible();
    await expectAccessible(page, "export menu");
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 390, height: 844 });
    await expectAccessible(page, "review on a phone");
  });
}

test("the theme can be switched and is remembered", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Switch to light mode" })).toBeVisible();
});

test("“How it works” goes to the steps on the start screen and opens them over a review, giving focus back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "How it works" }).click();
  await expect(page.getByRole("heading", { name: "How it works" })).toBeInViewport();
  await review(page);
  const link = page.getByRole("button", { name: "How it works" });
  await link.click();
  await expect(page.getByRole("dialog", { name: "How it works" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(link).toBeFocused();
});

for (const width of [320, 390, 1024, 1440]) {
  test(`nothing runs off the side at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await review(page);
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
}
