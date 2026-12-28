import { expect, test, type Page } from "@playwright/test";
import { readEvalSummary } from "@/lib/eval-summary";
import { proofLine } from "@/lib/proof";
import { SAMPLES } from "@/lib/samples";

const card = (page: Page) => page.getByRole("region", { name: "Questions to send" });
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

async function review(page: Page, text = SAMPLES[1].text) {
  await page.goto("/");
  await page.getByLabel("Client project request").fill(text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByRole("region", { name: "Review" })).toBeVisible();
}

test("the questions card is on screen after the analysis and copies the same message as the drawer", async ({ page }) => {
  await page.setViewportSize({ width: 1040, height: 992 });
  await review(page);
  // All of it, without scrolling the page or the column.
  await expect(card(page)).toBeInViewport({ ratio: 1 });
  await expect(card(page).getByRole("listitem")).toHaveCount(3);
  await expect(card(page).getByRole("listitem").first()).toContainText("P1 · Needed to quote");

  await card(page).getByRole("button", { name: "Copy as message" }).click();
  await expect(page.getByText("Message copied", { exact: true })).toBeVisible();
  const fromCard = await clipboard(page);
  expect(fromCard).toContain("Hi there,");

  await card(page).getByRole("button", { name: /^See all \d+ questions$/ }).click();
  const drawer = page.getByRole("dialog", { name: "Outputs" });
  await expect(drawer.getByRole("tab", { name: /^Questions/ })).toHaveAttribute("aria-selected", "true");
  await drawer.getByRole("button", { name: "Copy as message" }).click();
  expect(await clipboard(page)).toBe(fromCard);

  // The tone chosen in the drawer counts for the card too.
  await drawer.getByRole("radio", { name: "Formal" }).click();
  await drawer.getByRole("button", { name: "Copy as message" }).click();
  await expect.poll(() => clipboard(page)).toContain("Kind regards,");
  const formal = await clipboard(page);
  await page.evaluate(() => navigator.clipboard.writeText(""));
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await card(page).getByRole("button", { name: "Copy as message" }).click();
  await expect.poll(() => clipboard(page)).toBe(formal);

  await card(page).getByRole("button", { name: "Open draft brief" }).click();
  await expect(drawer.getByRole("tab", { name: "Brief" })).toHaveAttribute("aria-selected", "true");
});

test("the line on how the app was tested quotes the evaluation file and links to it", async ({ page }) => {
  await review(page);
  const line = page.getByRole("region", { name: "Brief readiness" }).getByRole("link", { name: /^Tested on \d+ written requests/ });
  await expect(line).toHaveText(proofLine(readEvalSummary()!));
  await expect(line).toHaveAttribute("href", "https://github.com/AnishOnGithub/briefready/blob/main/docs/EVAL_RESULTS.md");
});

test("on a phone the card is under the readiness box, and its links open the Outputs tab", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await review(page);
  await expect(card(page)).toHaveCount(1);
  const [ready, questions, points] = await Promise.all([page.getByRole("region", { name: "Brief readiness" }), card(page), page.getByRole("region", { name: "Review" })].map((l) => l.boundingBox()));
  expect(questions!.y).toBeGreaterThan(ready!.y);
  expect(questions!.y).toBeLessThan(points!.y);
  await card(page).getByRole("button", { name: /^See all/ }).click();
  await expect(page.getByRole("tab", { name: "Outputs" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: /^Questions/ })).toBeVisible();
});

test("with nothing left to ask, the card says so in one line", async ({ page }) => {
  await review(page, "We need a website for our bakery.");
  const review_ = page.getByRole("region", { name: "Review" });
  await review_.getByRole("group", { name: /^Missing/ }).getByRole("listitem").first().waitFor();
  for (;;) {
    const open = review_.getByRole("group", { name: /^(Missing|Unclear)/ }).getByRole("button", { name: /^Delete: / });
    if ((await open.count()) === 0) break;
    await open.first().click();
  }
  await expect(card(page)).toContainText("No open questions: every point is confirmed.");
  await expect(card(page).getByRole("button", { name: "Copy as message" })).toHaveCount(0);
  await expect(card(page).getByRole("button", { name: "Open draft brief" })).toBeVisible();
});

test("a reply written underneath our questions confirms only what the client wrote", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill("We need a website for our pottery studio with a contact form.");
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.getByRole("button", { name: "Copy as message" }).first().click();
  await expect(page.getByText("Message copied", { exact: true })).toBeVisible();
  const message = await page.evaluate(() => navigator.clipboard.readText());

  const reply = page.getByRole("textbox", { name: "Client reply" });
  await reply.fill(message.split("\n").filter((l) => /^\d\./.test(l)).join("\n"));
  await page.getByRole("button", { name: "Merge reply" }).click();
  await expect(page.getByText("Only your own questions")).toBeVisible();

  await reply.fill(message.replace(/^1\. .*$/m, "$&\nHome, Shop and Contact. We can spend £3,000."));
  await page.getByRole("button", { name: "Merge reply" }).click();
  const confirmed = page.getByRole("region", { name: "Review", exact: true }).getByRole("group", { name: /^Confirmed/ });
  await expect(confirmed).toContainText("£3,000");
  await expect(confirmed).not.toContainText(/booking|payments|hosting|logo/i);
});
