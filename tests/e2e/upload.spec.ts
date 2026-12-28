import { expect, test } from "@playwright/test";
import { expectAccessibleInBothThemes } from "../helpers/axe";

const FILES = "tests/fixtures/files";

for (const kind of ["txt", "md", "docx", "pdf"])
  test(`a .${kind} file: its text lands in the box, and only then is it analysed`, async ({ page }) => {
    const sent: string[] = [];
    page.on("request", (r) => r.method() === "POST" && sent.push(r.url()));
    await page.goto("/");
    const box = page.getByLabel("Client project request");
    await box.fill("From the phone call: they like blue.");
    await page.getByLabel("Request file").setInputFiles(`${FILES}/request.${kind}`);
    await expect(page.getByText(`Text added from request.${kind}. Check it before you analyse.`)).toBeVisible();
    await expect(box).toHaveValue(/^From the phone call: they like blue\.\n\n[\s\S]*pottery studio[\s\S]*Budget £3,000/);
    expect(sent).toEqual([]);
    await page.getByRole("radio", { name: "Quick check" }).click();
    await page.getByRole("button", { name: "Analyse request" }).click();
    await expect(page.getByRole("region", { name: "Review", exact: true }).getByRole("group", { name: /^Confirmed/ })).toContainText("£3,000");
  });

test("a scan is said to be one, and the box stays as it was", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Client project request").fill("My own text");
  await page.getByLabel("Request file").setInputFiles(`${FILES}/scanned.pdf`);
  await expect(page.getByText(/^This PDF has no text in it, so it is probably a scan/)).toBeVisible();
  await expect(page.getByLabel("Client project request")).toHaveValue("My own text");
  await expectAccessibleInBothThemes(page, "scanned file");
});

test("the Word and PDF readers are fetched only when needed", async ({ page }) => {
  const scripts = new Set<string>();
  page.on("request", (r) => /\.m?js(\?|$)/.test(r.url()) && scripts.add(r.url()));
  await page.goto("/", { waitUntil: "networkidle" });
  // Each kind asks for scripts that were not there before; plain text asks for none.
  for (const [kind, fetches] of [["txt", false], ["docx", true], ["pdf", true]] as const) {
    const before = scripts.size;
    await page.getByLabel("Request file").setInputFiles(`${FILES}/request.${kind}`);
    await expect(page.getByText(`Text added from request.${kind}. Check it before you analyse.`)).toBeVisible();
    expect(scripts.size > before, kind).toBe(fetches);
  }
});
