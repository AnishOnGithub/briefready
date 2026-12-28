import { expect, test } from "@playwright/test";

const REQUEST = "We need a website for our pottery studio with a contact form and a blog. Something modern. Launch by 30 June 2027. Budget £3,000.";

test("replies build on each other, and short answers are read with their question", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByLabel("Client project request").fill(REQUEST);
  await page.getByRole("button", { name: "Analyse request" }).click();
  const reply = page.getByRole("textbox", { name: "Client reply" });
  const merge = page.getByRole("button", { name: "Merge reply" });
  const confirmed = page.getByRole("region", { name: "Review", exact: true }).getByRole("group", { name: /^Confirmed/ });

  // Answered by number, in the order of the copied message.
  await reply.fill("1. Home, Shop and Contact\n2. Yes, 50% in advance is fine");
  await merge.click();
  await expect(page.getByText(/^2 resolved by the reply/)).toBeVisible();
  await expect(page.getByLabel("Label for: Page list: Home, Shop and Contact")).toHaveValue("confirmed");
  await expect(reply).toHaveValue("");

  // A second reply: the first one still counts, and its deadline replaces the request's.
  await reply.fill("Sorry, we need it by 14 February 2027.");
  await merge.click();
  await expect(page.getByLabel("Label for: By 14 February 2027")).toHaveValue("confirmed");
  await expect(page.getByLabel("Label for: By 30 June 2027")).toHaveCount(0);
  await expect(confirmed.getByText("“by 30 June 2027”")).toBeVisible();
  await expect(page.getByLabel("Label for: Page list: Home, Shop and Contact")).toHaveValue("confirmed");

  // Both are there after a refresh and a third reply, written under the question.
  await page.reload();
  await page.getByRole("button", { name: "Copy as message" }).first().click();
  await expect(page.getByText("Message copied", { exact: true })).toBeVisible();
  const asked = (await page.evaluate(() => navigator.clipboard.readText())).split("\n").find((l) => l.includes("main thing"))!;
  await reply.fill(`${asked}\nSell more pots online`);
  await merge.click();
  await expect(page.getByLabel("Label for: Main goal: Sell more pots online")).toHaveValue("confirmed");
  for (const kept of ["By 14 February 2027", "Page list: Home, Shop and Contact"]) await expect(page.getByLabel(`Label for: ${kept}`)).toHaveValue("confirmed");
});
