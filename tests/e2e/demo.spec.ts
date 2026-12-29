import { expect, test, type Page } from "@playwright/test";
import { AnswerCache } from "@/lib/ai/cache";
import { ProviderError } from "@/lib/ai/types";
import { analyze } from "@/lib/analyze";
import { DEMO_MESSAGE } from "@/lib/samples";
import type { ModelOutput } from "@/lib/types";
import { fakeProvider } from "../helpers/ai";
import { expectAccessibleInBothThemes } from "../helpers/axe";
import { aiOn } from "../helpers/page";

/** After the open preview (lib/plans.ts), when the daily count shows. */
const LIMITED = "2027-01-05T06:00:00Z";

const item = (ref: string, category: string, label: string, text: string, quote: string | null, checklistField: string | null = null) => ({ ref, category, label, text, quote, reason: quote ? null : "Not stated", checklistField, from: "request" });
/** A plain answer for the sample conversation. The rest of the pipeline is the real one. */
const ANSWER = {
  projectType: "website",
  summary: "A bakery website with a menu and a contact form.",
  items: [
    item("i1", "features", "confirmed", "Menu", "show our menu", "features"),
    item("i2", "features", "confirmed", "Contact form", "have a contact form", "features"),
    item("i3", "timeline", "confirmed", "Live by 15 March 2027", "15 March 2027", "deadline"),
    item("i4", "budget", "confirmed", "Budget: £1,800", "Budget is £1,800", "budget"),
    item("i5", "deliverables", "confirmed", "5 pages", "5 pages", "pages"),
  ],
  questions: [],
} as unknown as ModelOutput;

async function ai(page: Page, answer: ModelOutput | ProviderError | "offline") {
  const calls = { n: 0 };
  await aiOn(page);
  await page.route("**/api/analyze", async (r) => {
    calls.n++;
    if (answer === "offline") return r.abort("internetdisconnected");
    await r.fulfill({ json: await analyze(r.request().postDataJSON(), { provider: fakeProvider(answer), cache: new AnswerCache() }) });
  });
  return calls;
}
const start = (page: Page) => page.getByRole("button", { name: /What’s new in Round 3/i });
const bar = (page: Page) => page.getByRole("region", { name: "Demo: what’s new in Round 3" });
const next = (page: Page) => bar(page).getByRole("button", { name: "Next" });
const theme = (page: Page, t: string) => page.evaluate((x) => void (document.documentElement.dataset.theme = x), t);
const check = async (page: Page, where: string) => {
  for (const t of ["dark", "light"]) {
    await theme(page, t);
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
    await expectAccessibleInBothThemes(page, `${where}, ${t}`);
  }
};

/** From a finished step 1 to the end, checking what each step shows. */
async function walk(page: Page, each: (step: number) => Promise<void> = async () => {}) {
  const caption = bar(page).getByRole("status");
  await each(1);

  await next(page).click();
  await expect(caption).toHaveText(/Step 2 of 4.*Every point quotes the client. The deadline shows how it changed\./);
  await expect(page.locator("p", { hasText: "Changed over time" })).toBeInViewport({ ratio: 1 });
  await each(2);

  await next(page).click();
  await expect(caption).toHaveText(/Step 3 of 4.*agreed as version 1/);
  await expect(page.getByRole("textbox", { name: "New client message" })).toHaveValue(DEMO_MESSAGE);
  await expect(page.getByRole("textbox", { name: "New client message" })).toBeInViewport();
  await each(3);

  await next(page).click();
  await expect(caption).toHaveText(/Step 4 of 4.*Scope changes after agreement: added, changed, removed\./);
  const alerts = page.getByRole("tabpanel", { name: /Alerts/ });
  await expect(alerts.getByRole("listitem")).toHaveText([/Added.*online cake ordering/, /Changed.*£1,800 → £2,200/, /Removed.*contact form/]);
  await expect(alerts.getByRole("heading", { name: /Change-request note/ })).toBeVisible();
  await each(4);
}

test("the demo runs the real review with the AI, counts it once, and leaves the visitor's work alone", async ({ page }) => {
  test.slow(); // axe in both themes at every step: close to a minute on a busy computer
  await page.clock.setFixedTime(LIMITED);
  const calls = await ai(page, ANSWER);
  await page.goto("/");
  await page.getByLabel("Client project request").fill("My own unfinished text");
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("briefready:v1"))).toContain("My own unfinished text");
  const before = await page.evaluate(() => sessionStorage.getItem("briefready:v1"));

  await start(page).click();
  await expect(bar(page)).toBeFocused();
  await expect(bar(page).getByRole("status")).toHaveText(/Step 1 of 4.*just read by the AI review/);
  await walk(page, (n) => check(page, `demo step ${n}`));
  expect(calls.n).toBe(1);

  // Back undoes a step, and going on gives the same result without another review.
  await bar(page).getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("textbox", { name: "New client message" })).toHaveValue(DEMO_MESSAGE);
  await bar(page).getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("heading", { name: "Client replied?" })).toBeVisible();
  await next(page).click();
  // The app's own button does the same as Next.
  await page.getByRole("button", { name: "Check for scope changes" }).click();
  await expect(page.getByRole("tabpanel", { name: /Alerts/ }).getByRole("listitem")).toHaveCount(3);
  expect(calls.n).toBe(1);

  await bar(page).getByRole("button", { name: "Finish" }).click();
  await expect(page.getByLabel("Client project request")).toHaveValue("My own unfinished text");
  expect(await page.evaluate(() => sessionStorage.getItem("briefready:v1"))).toBe(before);
  await expect(start(page)).toBeFocused();
  await expect(page.getByText("AI reviews today: 1 of 3")).toBeVisible();

  // A second look the same day is not counted again.
  await start(page).click();
  await expect(bar(page).getByRole("status")).toHaveText(/just read by the AI review/);
  await bar(page).getByRole("button", { name: "Exit demo" }).click();
  await expect(page.getByText("AI reviews today: 1 of 3")).toBeVisible();
});

test("without an AI the demo uses the quick check, says so, and works from the keyboard", async ({ page }) => {
  await page.clock.setFixedTime(LIMITED);
  await page.goto("/");
  await start(page).focus();
  await page.keyboard.press("Enter");
  await expect(bar(page).getByRole("status")).toHaveText(/read by the Quick check \(fixed rules, no AI\), because the AI review is not available right now/);
  for (const step of [2, 3, 4]) {
    if (step === 2) await next(page).focus();
    await page.keyboard.press("Enter");
    await expect(bar(page).getByRole("status")).toContainText(`Step ${step} of 4`);
  }
  await expect(page.getByRole("tabpanel", { name: /Alerts/ }).getByRole("listitem")).toHaveCount(3);
  await page.keyboard.press("Enter");
  await expect(start(page)).toBeFocused();
  await expect(page.getByText("AI reviews today: 0 of 3")).toBeVisible();
});

for (const [name, answer] of [["times out", new ProviderError("timeout", undefined, { retryable: false })], ["cannot be reached", "offline"]] as const) {
  test(`when the AI ${name}, the demo goes on with the quick check and says so`, async ({ page }) => {
    await ai(page, answer);
    await page.goto("/");
    await expect(page.getByText("AI ready", { exact: true })).toBeVisible();
    await start(page).click();
    await expect(bar(page).getByRole("status")).toHaveText(/Quick check \(fixed rules, no AI\), because the AI review did not answer/);
    await walk(page);
  });
}

test("with today's AI reviews used up, the demo does not ask for one", async ({ page }) => {
  const calls = await ai(page, ANSWER);
  const d = new Date();
  await page.addInitScript((day) => localStorage.setItem("briefready:plan", JSON.stringify({ day, used: 3, access: false })), `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
  await page.goto("/");
  await start(page).click();
  await expect(bar(page).getByRole("status")).toHaveText(/because today’s AI reviews are used up/);
  expect(calls.n).toBe(0);
});

for (const [name, size] of [["phone", { width: 320, height: 640 }], ["tablet", { width: 1040, height: 992 }]] as const) {
  test(`the demo fits a ${name}`, async ({ page }) => {
  test.slow();
    await page.setViewportSize(size);
    await page.goto("/");
    await start(page).click();
    await expect(bar(page).getByRole("status")).toContainText("Quick check");
    await walk(page, async (n) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
      for (const b of ["Back", "Exit demo"]) await expect(bar(page).getByRole("button", { name: b })).toBeInViewport({ ratio: 1 });
      await check(page, `demo step ${n} on a ${name}`);
    });
    // Nothing that opened covers the demo's own buttons.
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
