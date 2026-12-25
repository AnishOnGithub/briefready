import { expect, test } from "@playwright/test";
import { buildResult, runRules } from "@/lib/pipeline";
import type { ModelOutput } from "@/lib/types";

const TEXT = "We need a website with a contact form and a blog. Budget is £3,000.";
const NOW = Date.parse("2026-12-25T12:00:00Z");

const item = (ref: string, quote: string, field: string, category: ModelOutput["items"][number]["category"]): ModelOutput["items"][number] => ({
  ref, category, label: "confirmed", text: quote, quote, reason: null, checklistField: field, from: "request",
});
const respond = (request: string, reply: string | undefined, items: ModelOutput["items"]) =>
  buildResult({
    sources: { request, reply },
    rules: runRules(request, new Date(NOW)),
    mode: "full",
    model: "mocked-model",
    modelOutput: { projectType: "website", summary: "", items, questions: [] },
    startedAt: NOW,
    now: () => NOW,
  });

/** The model returns the same points in a different order each time, as a real one can. */
test("edits, relabels, deletions and added points survive re-analysis and a reply merge", async ({ page }) => {
  test.fail(); // known bug: points are numbered by position and re-analysis starts from scratch
  const form = (r: string) => item(r, "contact form", "features", "features");
  const blog = (r: string) => item(r, "blog", "features", "features");
  const money = (r: string) => item(r, "£3,000", "budget", "budget");
  const orders = [
    [form("i1"), blog("i2"), money("i3")],
    [money("i1"), form("i2"), blog("i3")],
    [blog("i1"), money("i2"), form("i3")],
  ];
  let call = 0;
  await page.route("**/api/analyze", async (route) => {
    const body = route.request().postDataJSON() as { text: string; reply?: string };
    const json = respond(body.text, body.reply, orders[call++ % orders.length]);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(json) });
  });

  await page.goto("/");
  await page.getByLabel("Client project request").fill(TEXT);
  await page.getByRole("button", { name: "Analyse request" }).click();
  const review = page.getByRole("region", { name: "Review" });
  await expect(review).toBeVisible();

  await page.getByRole("button", { name: "Edit: contact form" }).click();
  await page.getByLabel("Edit point").fill("Contact form with file upload");
  await page.getByLabel("Edit point").press("Enter");
  await page.getByLabel("Label for: £3,000").selectOption("unclear");
  await page.getByRole("button", { name: "Delete: blog" }).click();
  await page.getByRole("button", { name: "Add a point to Confirmed" }).click();
  await page.getByLabel("New point for Confirmed").fill("Agreed by phone: two languages");
  await page.getByRole("button", { name: "Add", exact: true }).click();

  const expectMyChanges = async () => {
    await expect(review.getByText("Contact form with file upload", { exact: true })).toBeVisible({ timeout: 5_000 });
    await expect(page.getByLabel("Label for: £3,000")).toHaveValue("unclear");
    await expect(page.getByRole("button", { name: "Delete: blog" })).toHaveCount(0);
    await expect(review.getByText("Agreed by phone: two languages", { exact: true })).toBeVisible();
    await expect(review.getByText(/^Edited by you/)).toHaveCount(2);
  };
  await expectMyChanges();

  await page.getByRole("button", { name: "Edit request" }).click();
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expectMyChanges();

  await page.getByLabel("Client reply").fill("Launch by 14 February 2027.");
  await page.getByRole("button", { name: /Merge reply/ }).click();
  await expect(review.getByText(/14 February 2027/).first()).toBeVisible();
  await expectMyChanges();
});
