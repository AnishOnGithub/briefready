import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { analyze } from "@/lib/analyze";
import { fakeProvider, recordedOutput } from "../helpers/ai";
import { expectAccessibleInBothThemes } from "../helpers/axe";
import { aiOn } from "../helpers/page";

const REQUEST = "We need a website for our pottery studio with a contact form. Launch by 30 June 2027. Budget £3,000.";
const TITLE = "Out of scope (confirm with client)";
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test("what is not included: decided in the brief, and right in every export", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill(REQUEST);
  await page.getByRole("button", { name: "Analyse request" }).click();

  const outputs = page.getByRole("region", { name: "Outputs" });
  const list = outputs.getByRole("region", { name: TITLE });
  await expect(list.getByRole("listitem")).toHaveCount(5);
  await expectAccessibleInBothThemes(page, "out of scope, undecided");

  await list.getByRole("button", { name: "Mark as included: Product or stock photography" }).click();
  await list.getByRole("button", { name: "Mark as not included: SEO beyond the basic setup" }).click();
  await list.getByRole("button", { name: "Dismiss: Domain and hosting renewal after year 1" }).click();

  // Included: a deliverable in the user's name, in the review and in the brief.
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(outputs.getByRole("button", { name: "Product or stock photography (added by you)" })).toBeVisible();
  const point = page.getByRole("region", { name: "Review", exact: true }).getByRole("listitem").filter({ hasText: "Product or stock photography" });
  await expect(point).toContainText("Added by you");
  await expect(list.getByRole("listitem").filter({ hasText: "SEO beyond" })).toContainText("Not included");
  await expectAccessibleInBothThemes(page, "out of scope, decided");

  const check = (text: string) => {
    expect(text).toContain("Product or stock photography (added by you)");
    const section = text.slice(text.indexOf(TITLE)).split("\n\n")[0];
    expect(section).toContain("- To confirm: is writing the page text included?");
    expect(section).toContain("- Not included: SEO beyond the basic setup");
    expect(section).not.toMatch(/photography|renewal/);
  };
  await outputs.getByRole("button", { name: "Copy brief" }).click();
  await expect(page.getByText("Brief copied as plain text", { exact: true })).toBeVisible();
  check(await clipboard(page));
  await outputs.getByRole("radio", { name: "Markdown" }).click();
  await outputs.getByRole("button", { name: "Copy brief" }).click();
  await expect(page.getByText("Brief copied as Markdown", { exact: true })).toBeVisible();
  const markdown = await clipboard(page);
  expect(markdown).toContain(`## ${TITLE}`);
  check(markdown);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  await page.getByRole("menuitem", { name: "Download .md" }).click();
  check(readFileSync(await (await download).path(), "utf8"));

  await page.emulateMedia({ media: "print" });
  const print = page.locator("#print-brief");
  await expect(print).toContainText("Not included: SEO beyond the basic setup");
  await expect(print).toContainText("To confirm: is writing the page text included?");
  await expect(print).toContainText("Product or stock photography (added by you)");
  await page.emulateMedia({ media: "screen" });

  // Kept over a reload, and each decision can be taken back.
  await page.reload();
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await list.getByRole("button", { name: "Undo: not included: SEO beyond the basic setup" }).click();
  await expect(list.getByRole("button", { name: "Mark as not included: SEO beyond the basic setup" })).toBeVisible();
  await point.getByRole("button", { name: /^Delete/ }).click();
  await expect(list.getByRole("button", { name: "Mark as included: Product or stock photography" })).toBeVisible();
});

test("AI suggestions are tagged, and never points of the review", async ({ page }) => {
  const output = { ...recordedOutput("01-website-vague"), notIncluded: [{ text: "Google Business Profile setup", reason: "Local customers search there first" }] };
  const result = await analyze({ text: REQUEST }, { provider: fakeProvider(output) });
  await page.route("**/api/analyze", (r) => r.fulfill({ json: result }));
  await aiOn(page);
  await page.goto("/");
  await page.getByLabel("Client project request").fill(REQUEST);
  await page.getByRole("button", { name: "Analyse request" }).click();

  const list = page.getByRole("region", { name: TITLE });
  const row = list.getByRole("listitem").filter({ hasText: "Google Business Profile setup" });
  await expect(row).toContainText("AI suggestion");
  await expect(row).toContainText("Local customers search there first");
  await expect(page.getByRole("region", { name: "Review", exact: true })).not.toContainText("Google Business Profile");
  await expectAccessibleInBothThemes(page, "AI suggestion");
});

test("what the client does themselves is Confirmed, Not included, and not asked about", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill("Bakery website with a contact form. We will handle SEO ourselves. Hosting aur maintenance hum khud dekh lenge.");
  await page.getByRole("button", { name: "Analyse request" }).click();

  const review = page.getByRole("region", { name: "Review", exact: true });
  for (const name of ["SEO", "Hosting", "Maintenance after launch"]) {
    await expect(review.getByRole("listitem").filter({ hasText: `${name}: Handled by the client` })).toBeVisible();
  }
  const outputs = page.getByRole("region", { name: "Outputs" });
  const seo = outputs.getByRole("region", { name: TITLE }).getByRole("listitem").filter({ hasText: "SEO (handled by the client)" });
  await expect(seo).toContainText("“We will handle SEO ourselves”");
  await expect(seo).toContainText("Not included");
  // It is the client's statement, not the user's decision: there is nothing to undo here.
  await expect(seo.getByRole("button")).toHaveCount(0);
  await expectAccessibleInBothThemes(page, "out of scope, said by the client");

  await outputs.getByRole("button", { name: "Copy brief" }).click();
  await expect(page.getByText("Brief copied as plain text", { exact: true })).toBeVisible();
  expect(await clipboard(page)).toContain("- Not included: Hosting (handled by the client)");
  await outputs.getByRole("tab", { name: /^Questions/ }).click();
  await expect(outputs.getByRole("tabpanel")).not.toContainText(/hosting|google search|ongoing support/i);
});
