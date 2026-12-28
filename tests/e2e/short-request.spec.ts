import { expect, test } from "@playwright/test";

/** The request box is as high as its text, so no blank space opens above what follows it. */
for (const [width, height] of [[1440, 900], [1040, 800], [390, 844]] as const) {
  test(`a one-line request leaves no gap below it at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.getByRole("radio", { name: "Quick check" }).click();
    await page.getByLabel("Client project request").fill("need a logo for my cafe");
    await page.getByRole("button", { name: "Analyse request" }).click();
    if (width < 700) await page.getByRole("tab", { name: "Request" }).click();
    const source = page.getByRole("region", { name: "Original request" });
    await expect(source).toBeVisible();
    const gap = await source.evaluate((el) => el.nextElementSibling!.getBoundingClientRect().top - el.querySelector("[data-pulse-box]")!.getBoundingClientRect().bottom);
    expect(gap).toBeLessThanOrEqual(24);
    expect(gap).toBeGreaterThan(0);
  });
}
