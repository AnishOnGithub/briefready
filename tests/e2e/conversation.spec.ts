import { expect, test } from "@playwright/test";
import { SAMPLE_THREAD } from "@/lib/samples";

test("conversation: import, correct the split, review, agree, alert, change note", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: /Conversation/ }).click();
  await page.getByLabel("Conversation with the client").fill(SAMPLE_THREAD);
  await expect(page.getByText("5 messages found")).toBeVisible();
  await expect(page.getByLabel("Which one are you?")).toHaveValue("You");
  await expect(page.getByRole("radiogroup", { name: "Who wrote message 2" }).getByRole("radio", { name: "Me" })).toBeChecked();

  // The split can be corrected: join two messages and take them apart again.
  await page.getByRole("button", { name: "Split message 5" }).click();
  await expect(page.getByText("6 messages found")).toBeVisible();
  await page.getByRole("button", { name: "Merge message 6 into the one above" }).click();
  await expect(page.getByText("5 messages found")).toBeVisible();

  await page.getByRole("button", { name: "Analyse conversation" }).click();
  const review = page.getByRole("region", { name: "Review" });
  const deadline = review.getByRole("listitem").filter({ has: page.getByLabel(/^Label for: 15 March 2027/) });
  await expect(deadline).toContainText(/“ASAP” \(message 1\).*1 March 2027” \(message 3\).*“15 March 2027” \(message 5\)/);

  // A reply before the agreement becomes the next message.
  await page.getByLabel("Client reply").fill("Yes, we have photos and a logo.");
  await page.getByRole("button", { name: "Merge reply" }).click();
  await expect(page.getByRole("region", { name: "Conversation", exact: true })).toContainText("Yes, we have photos and a logo.");

  await page.getByRole("toolbar").getByRole("button", { name: "Mark brief as agreed" }).click();
  await expect(page.getByText("Agreed as version 1")).toBeVisible();

  await page.getByRole("textbox", { name: "New client message" }).fill("Looks great. Budget is still £1,800. Can you also add an online shop? And we now need it by 1 March 2027.");
  await page.getByRole("button", { name: "Check for scope changes" }).click();
  const alerts = page.getByRole("tabpanel", { name: /Alerts/ });
  await expect(alerts.getByRole("listitem")).toHaveCount(2);
  await expect(alerts).toContainText("New feature after agreement: likely needs a revised quote");
  await expect(alerts).toContainText("15 March 2027 → 1 March 2027");
  await expect(alerts).toContainText("message 7");

  await alerts.getByRole("button", { name: "Copy change-request note" }).click();
  await expect(page.getByText("Note copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("- Deadline: 15 March 2027 → 1 March 2027");

  // Accepting a change updates the brief, which can then be agreed again.
  await alerts.getByRole("button", { name: "Update the brief" }).click();
  await expect(alerts.getByText("In the brief")).toBeVisible();
  await alerts.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByLabel("Label for: 1 March 2027")).toHaveValue("confirmed");
  await page.getByRole("toolbar").getByRole("button", { name: "Agree version 2" }).click();
  await page.getByRole("tab", { name: /Versions/ }).click();
  const versions = page.getByRole("tabpanel", { name: /Versions/ });
  await expect(versions.getByRole("heading")).toHaveText(["Version 2", "Version 1"]);
  await expect(versions).toContainText(/Changed.*15 March 2027.*→.*1 March 2027/);

  // Everything is still there after a refresh, and after the same conversation is analysed again.
  await page.reload();
  await expect(page.getByText("Agreed as version 2")).toBeVisible();
  await page.getByRole("button", { name: "Re-analyse" }).click();
  await expect(page.getByLabel("Label for: 1 March 2027")).toHaveValue("confirmed");
  await expect(page.getByText("Agreed as version 2")).toBeVisible();
});

test("a single message can be agreed and watched too", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Client project request").fill("We need a 5 page website with a blog. Budget £2,000.");
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.getByRole("toolbar").getByRole("button", { name: "Mark brief as agreed" }).click();
  await page.getByRole("textbox", { name: "New client message" }).fill("We don't need the blog any more. Thanks!");
  await page.getByRole("button", { name: "Check for scope changes" }).click();
  await page.getByRole("button", { name: "Remove from the brief" }).click();
  await expect(page.getByLabel("Label for: Blog")).toHaveCount(0);
  await page.getByRole("textbox", { name: "New client message" }).fill("Have a nice weekend!");
  await page.getByRole("button", { name: "Check for scope changes" }).click();
  await expect(page.getByText("No changes to the agreed brief", { exact: true })).toBeVisible();
});

test("an addition asked as a question raises an alert next to a changed budget and a removal", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: "Quick check" }).click();
  await page.getByRole("button", { name: "WhatsApp conversation" }).click();
  await page.getByRole("button", { name: "Analyse conversation" }).click();
  await page.getByRole("toolbar").getByRole("button", { name: "Mark brief as agreed" }).click();
  await page.getByRole("textbox", { name: "New client message" }).fill("Could we also add online cake ordering? And our budget is now £2,200. We don't need the contact form anymore.");
  await page.getByRole("button", { name: "Check for scope changes" }).click();
  const alerts = page.getByRole("tabpanel", { name: /Alerts/ });
  await expect(alerts.getByRole("listitem")).toHaveCount(3);
  await expect(alerts.getByRole("listitem").nth(0)).toContainText("Added");
  await expect(alerts.getByRole("listitem").nth(0)).toContainText("online cake ordering");
  await expect(alerts.getByRole("listitem").nth(1)).toContainText("£1,800 → £2,200");
  await expect(alerts.getByRole("listitem").nth(2)).toContainText("Removed");
});
