import { expect, test, type Page } from "@playwright/test";
import { expectAccessibleInBothThemes } from "../helpers/axe";

const REQUEST = "We need a website for our pottery studio with a contact form. Something modern and SECRETWORD. Launch by 30 June 2027. Budget £3,000.";
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
async function share(page: Page, request = REQUEST) {
  await page.goto("/");
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill(request);
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.getByLabel("Client name (optional)").fill("Mina’s Pottery");
  await page.getByRole("button", { name: "Export" }).click();
  await page.getByRole("menuitem", { name: "Share read-only brief" }).click();
  return page.getByRole("dialog", { name: "Share read-only brief" });
}

test("a read-only link: warned first, opened by the client, answered and pasted back", async ({ page, context }) => {
  const dialog = await share(page);
  await expect(dialog.getByText("Anyone with this link can read the brief. Don’t include anything private.")).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Create link" }).click();
  await expectAccessibleInBothThemes(page, "share");
  await dialog.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied", { exact: true })).toBeVisible();
  const link = await clipboard(page);
  expect(link).toMatch(/\/brief#b=[\w-]+$/);
  expect(link.length).toBeLessThan(2000);

  // Both pages share one browser profile here, so what the sender's page keeps is not the client's page's doing.
  const kept = await page.evaluate(() => Object.keys(localStorage));
  const client = await context.newPage();
  const requests: string[] = [];
  client.on("request", (r) => requests.push(r.url() + (r.postData() ?? "")));
  await client.goto(link);
  await expect(client.getByRole("heading", { level: 1 })).toHaveText("Project brief for Mina’s Pottery");
  await expect(client.getByRole("region", { name: "Brief", exact: true })).toContainText("£3,000");
  await expect(client.getByText("SECRETWORD")).toHaveCount(0);
  await expect(client.getByRole("heading", { name: "Original request" })).toHaveCount(0);
  await expect(client.getByRole("button", { name: "Copy my answers" })).toBeDisabled();
  await expectAccessibleInBothThemes(client, "shared brief");
  await client.getByLabel(/^1\. /).fill("Home, Shop and Contact");
  await client.getByRole("button", { name: "Copy my answers" }).click();
  await expect(client.getByText("Answers copied. Paste them in your reply", { exact: true })).toBeVisible();
  const answers = await clipboard(client);
  expect(answers).toMatch(/^1\. Which pages .*\?\nHome, Shop and Contact$/);
  // The brief is in no request, and nothing is kept.
  expect(requests.some((r) => r.includes("b=") || r.includes("Shop and Contact"))).toBe(false);
  expect(await client.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)])).toEqual(kept);
  await client.setViewportSize({ width: 320, height: 800 });
  expect(await client.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // Back with the sender.
  await page.keyboard.press("Escape");
  await page.getByRole("textbox", { name: "Client reply" }).fill(answers);
  await page.getByRole("button", { name: "Merge reply" }).click();
  await expect(page.getByText(/resolved by the reply/)).toBeVisible();
});

test("the original request only when chosen; a very long brief offers the text instead", async ({ page, context }) => {
  const long = `${REQUEST} ${Array.from({ length: 60 }, (_, i) => `Customers can ${["browse", "compare", "review", "save", "share"][i % 5]} ${String.fromCharCode(97 + (i % 26))}${(i * 7919).toString(36)} items.`).join(" ")}`;
  const dialog = await share(page, long);
  await dialog.getByLabel("Include the original request and the quotes").check();
  await dialog.getByRole("button", { name: "Create link" }).click();
  await expect(dialog.getByText(/This link is [\d,]+ characters long/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Copy link anyway" })).toBeVisible();
  const link = await dialog.getByLabel("Link to the brief").inputValue();
  await dialog.getByRole("button", { name: "Copy brief" }).click();
  expect(await clipboard(page)).toMatch(/^DRAFT PROJECT BRIEF/);

  const client = await context.newPage();
  await client.goto(link);
  await expect(client.getByRole("region", { name: "Original request" })).toContainText("SECRETWORD");
  // Cut on the way.
  await client.goto("about:blank");
  await client.goto(link.slice(0, 1500));
  await expect(client.getByText("This link doesn’t hold a brief")).toBeVisible();
  await expectAccessibleInBothThemes(client, "broken link");
});

test("a browser that can’t compress still gets the brief as text", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, "CompressionStream"));
  const dialog = await share(page);
  await dialog.getByRole("button", { name: "Create link" }).click();
  await expect(dialog.getByText(/^No link could be made/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Copy brief" })).toBeVisible();
});
