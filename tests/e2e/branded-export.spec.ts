import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessibleInBothThemes } from "../helpers/axe";

const REQUEST = "We need a website for our pottery studio with a contact form. Launch by 30 June 2027. Budget £3,000.";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#1d4ed8"/></svg>';

async function analyse(page: Page) {
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill(REQUEST);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByRole("region", { name: "Brief readiness" })).toBeVisible();
}
async function markdown(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  await page.getByRole("menuitem", { name: "Download .md" }).click();
  return readFileSync(await (await download).path(), "utf8");
}

test("without your details the export is plain, and print shows the brief alone", async ({ page }) => {
  await page.goto("/");
  await analyse(page);
  expect(await markdown(page)).toMatch(/^# Draft project brief: website/);

  const paper = page.locator("#print-brief");
  await expect(paper).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(paper).toBeVisible();
  await expect(paper.locator("header, footer")).toHaveCount(0);
  // Nothing of the app: no header, toolbar, review, questions or toast, and no room left for them.
  for (const s of ["#main", "body > header", "#area-review", "#area-source", "#area-outputs"]) await expect(page.locator(s)).toBeHidden();
  expect(await paper.locator("button, input, select").count()).toBe(0);
  expect(await page.evaluate(() => document.body.scrollHeight - document.getElementById("print-brief")!.offsetHeight)).toBeLessThan(5);
});

test("your details and the client's name head the printed brief and the download", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("menuitem", { name: "Your details" }).click();
  const dialog = page.getByRole("dialog", { name: "Your details" });
  await dialog.getByLabel("Your name").fill("Asha Rao");
  await dialog.getByLabel("Business name").fill("Rao Studio");
  await dialog.getByLabel("Email or phone").fill("hello@example.com");
  await dialog.getByLabel("Website").fill("rao.example");
  const logo = dialog.getByLabel("Logo file");
  await logo.setInputFiles({ name: "big.png", mimeType: "image/png", buffer: Buffer.alloc(201 * 1024) });
  await expect(dialog.getByText("This file is 201 KB. The limit is 200 KB.")).toBeVisible();
  await logo.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(dialog.getByText("This file can’t be shown as an image.")).toBeVisible();
  await logo.setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") });
  await expect(dialog.getByText("Use a PNG or SVG file.")).toBeVisible();
  await logo.setInputFiles({ name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from(SVG) });
  await expect(dialog.getByAltText("Your logo")).toBeVisible();
  await expectAccessibleInBothThemes(page, "your details");
  await dialog.getByRole("button", { name: "Done" }).click();

  // Kept over a reload, and used by every review.
  await page.reload();
  await analyse(page);
  await page.getByLabel("Client name (optional)").fill("Mina’s Pottery");
  const md = await markdown(page);
  expect(md).toMatch(/^!\[Rao Studio\]\[logo\]\n\n\*\*Rao Studio\*\* · Asha Rao\n\nPrepared for \*\*Mina’s Pottery\*\* · \d+ \w+ \d{4}\n\n---\n\n# Draft project brief/);
  expect(md).toContain("Rao Studio · hello@example.com · rao.example");
  expect(md.trimEnd().split("\n").at(-1)).toMatch(/^\[logo\]: data:image\/svg\+xml;base64,/);

  await page.emulateMedia({ media: "print" });
  const paper = page.locator("#print-brief");
  await expect(paper.locator("header")).toContainText("Rao StudioAsha RaoPrepared for Mina’s Pottery");
  await expect(paper.locator("header img")).toBeVisible();
  await expect(paper.locator("footer")).toHaveText("Rao Studio · hello@example.com · rao.example");
  await page.emulateMedia({ media: null });
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
  expect(pdf).toMatch(/\/MediaBox \[0 0 59[45][.\d]* 84[12][.\d]*\]/); // A4

  // What is copied to send in a message stays the brief alone.
  await page.getByRole("button", { name: "Copy brief" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^DRAFT PROJECT BRIEF/);
});
