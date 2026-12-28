import { expect, test } from "@playwright/test";
import { expectAccessibleInBothThemes } from "../helpers/axe";

test("scope risk: one line that opens to the warning signs, and is in no export", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill("Need a quick website like Amazon for my store, should be easy. ASAP please.");
  await page.getByRole("button", { name: "Analyse request" }).click();

  const box = page.getByRole("region", { name: "Brief readiness" });
  const line = box.getByText("Scope risk: high · 5 warning signs");
  await expect(line).toBeVisible();
  await expect(box.getByText("usually hides a long feature list.")).toBeHidden();
  await line.click();
  const sign = box.getByRole("listitem").filter({ hasText: "Clone request" });
  await expect(sign).toContainText("like Amazon");
  await expect(sign).toContainText("usually hides a long feature list.");
  await expectAccessibleInBothThemes(page, "scope risk, open");

  await page.getByRole("button", { name: "Copy all" }).click();
  await expect(page.getByText(/copied/i).first()).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toMatch(/scope risk|warning sign|clone request/i);
});
