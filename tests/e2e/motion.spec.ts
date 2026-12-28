import { expect, test, type Page } from "@playwright/test";
import { EXAMPLE_REQUEST } from "@/lib/samples";

/** Every other test runs with reduced motion. These run with motion on and check where things end up. */
test.use({ contextOptions: { reducedMotion: "no-preference" } });

const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().iterations === Infinity));
const example = (page: Page) => page.getByRole("complementary", { name: "Example" });
const group = (page: Page, name: RegExp) => page.getByRole("region", { name: "Review" }).getByRole("group", { name });

async function review(page: Page, text = EXAMPLE_REQUEST) {
  await page.goto("/");
  await page.getByLabel("Client project request").fill(text);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByRole("region", { name: "Review" })).toBeVisible();
  await settled(page);
}

test("the example marks itself up once, waits under the pointer, replays, and loads into the box", async ({ page }) => {
  await page.setViewportSize({ width: 1040, height: 992 });
  await page.mouse.move(800, 200);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Analyse request" })).toBeInViewport({ ratio: 1 });
  const question = example(page).locator("[aria-hidden] p").last();
  const opacity = () => question.evaluate((el) => Number(getComputedStyle(el).opacity));

  await page.mouse.move(100, 900);
  await expect.poll(opacity).toBe(1);
  await expect(question).toHaveText(/around 3 lakh/);

  const states = () => example(page).evaluate((el) => el.getAnimations({ subtree: true }).map((a) => a.playState));
  await example(page).getByRole("button", { name: "Replay" }).click();
  expect(await opacity()).toBeLessThan(1);
  await page.mouse.move(100, 900);
  await example(page).hover();
  await expect.poll(async () => (await states()).includes("paused")).toBe(true);
  await page.mouse.move(100, 900);
  await expect.poll(opacity).toBe(1);

  // Typing works while it plays.
  await example(page).getByRole("button", { name: "Replay" }).click();
  await page.getByLabel("Client project request").fill("typed at once");
  await expect(page.getByLabel("Client project request")).toHaveValue("typed at once");
  await example(page).getByRole("button", { name: "Try this example" }).click();
  await expect(page.getByLabel("Client project request")).toHaveValue(EXAMPLE_REQUEST);
});

test("a changed label moves the card to its group; delete can be undone; agreeing leaves a stamp", async ({ page }) => {
  await review(page);
  await expect(group(page, /^Missing 9/)).toBeVisible();
  await expect(group(page, /^Unclear 3/)).toBeVisible();

  await page.getByLabel("Label for: Hosting and domain").selectOption("unclear");
  await settled(page);
  await expect(group(page, /^Missing 8/)).toBeVisible();
  await expect(group(page, /^Unclear 4/).getByText("Hosting and domain")).toBeVisible();
  // The keyboard went with the card.
  await expect(page.getByLabel("Label for: Hosting and domain")).toBeFocused();
  await expect(page.getByRole("img", { name: "2 confirmed, 4 unclear, 8 missing" })).toBeVisible();

  const names = () => group(page, /^Missing/).getByRole("listitem").allInnerTexts();
  const before = await names();
  await page.getByRole("button", { name: "Delete: SEO needs" }).click();
  await settled(page);
  expect(await names()).toHaveLength(before.length - 1);
  // The picture of the deleted card is gone too.
  await expect(page.getByText("SEO needs", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await settled(page);
  expect(await names()).toEqual(before);

  await page.getByRole("button", { name: "Mark brief as agreed" }).click();
  await expect(page.getByText("Agreed as version 1")).toBeVisible();
  await expect(page.getByText("Agreed v1", { exact: true })).toBeVisible();
  await settled(page);
  // Everything is back in the page's own layout: nothing keeps a transform.
  expect(await page.locator("[data-flip]").evaluateAll((els) => els.filter((e) => getComputedStyle(e).transform !== "none").length)).toBe(0);
});

test("a merged reply marks the points it changed", async ({ page }) => {
  await review(page);
  await page.getByLabel("Client reply").fill("Our budget is up to ₹3,00,000. It must be live by 20 October 2027.");
  await page.getByRole("button", { name: "Merge reply" }).click();
  await settled(page);
  const confirmed = group(page, /^Confirmed/);
  await expect(confirmed.getByText("Updated from reply")).toHaveCount(2);
  await expect(group(page, /^(Missing|Unclear)/).getByText("Updated from reply")).toHaveCount(0);
});

test("copy buttons say so on the button and keep their name", async ({ page }) => {
  await review(page);
  const copy = page.getByRole("button", { name: "Copy brief", exact: true });
  const width = (await copy.boundingBox())!.width;
  await copy.click();
  await expect(copy.getByText("Copied")).toHaveCSS("opacity", "1");
  expect((await copy.boundingBox())!.width).toBe(width);
  await expect(copy.getByText("Copied")).toHaveCSS("opacity", "0");
});

test("the switch in the shortcuts dialog turns motion off, and is remembered", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Rule-based only")).toBeVisible();
  await page.keyboard.press("?");
  await page.getByRole("switch", { name: "Reduce motion" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");
  // The example is finished at once.
  expect(await example(page).evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length)).toBe(0);
  await expect(page.getByText("Rule-based only")).toBeVisible();
  await page.keyboard.press("?");
  await page.getByRole("switch", { name: "Reduce motion" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-motion");
});
