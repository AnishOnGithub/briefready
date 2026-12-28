import { expect, test } from "@playwright/test";
import { loadFixtures } from "@/scripts/fixtures";
import { expectAccessibleInBothThemes } from "../helpers/axe";

const REQUEST = loadFixtures().find((f) => f.id === "48-hinglish-clothing")!.text;

test("a Hinglish shop request gets the online store checklist and questions", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill(REQUEST);
  await page.getByRole("button", { name: "Analyse request" }).click();

  await expect(page.getByLabel("Project type")).toHaveValue("online_store");
  for (const topic of ["Product catalogue size and variants", "Platform: Shopify, WooCommerce or custom", "Payment provider and methods"]) {
    await expect(page.getByRole("listitem").filter({ hasText: topic }).filter({ hasText: "Blocks quote" }).first()).toBeVisible();
  }
  await expect(page.locator("#area-review").getByText("SEO", { exact: false })).toHaveCount(0);
  await expectAccessibleInBothThemes(page, "online store review");
});
