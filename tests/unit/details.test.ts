import { describe, expect, test } from "vitest";
import { DetailsSchema, letterhead, NO_DETAILS, withLetterhead } from "@/lib/details";

const DAY = new Date("2026-12-28T10:00:00");
const LOGO = "data:image/png;base64,iVBORw0KGgo=";
const FULL = { name: "Asha Rao", business: "Rao Studio", contact: "hello@example.com", website: "rao.example", logo: LOGO };

describe("header and footer of an exported brief", () => {
  test("nothing set: the export stays exactly as it was", () => {
    expect(letterhead(NO_DETAILS, "", DAY)).toBeNull();
    expect(letterhead(NO_DETAILS, "   ", DAY)).toBeNull();
    expect(withLetterhead("# Brief", null)).toBe("# Brief");
  });
  test("everything set", () => {
    const h = letterhead(FULL, "Mina", DAY)!;
    expect(h).toMatchObject({ title: "Rao Studio", subtitle: "Asha Rao", client: "Mina", date: "28 December 2026", footer: "Rao Studio · hello@example.com · rao.example" });
    expect(withLetterhead("# Brief", h).split("\n\n")).toEqual([
      "![Rao Studio][logo]",
      "**Rao Studio** · Asha Rao",
      "Prepared for **Mina** · 28 December 2026",
      "---",
      "# Brief",
      "---",
      "Rao Studio · hello@example.com · rao.example",
      `[logo]: ${LOGO}`,
    ]);
  });
  test("only a name: it takes the place of the business", () => {
    expect(letterhead({ ...NO_DETAILS, name: "Asha Rao" }, "", DAY)).toMatchObject({ title: "Asha Rao", subtitle: "", footer: "Asha Rao" });
  });
  test("only a client name: no empty footer", () => {
    const md = withLetterhead("# Brief", letterhead(NO_DETAILS, "Mina", DAY));
    expect(md).toBe("Prepared for **Mina** · 28 December 2026\n\n---\n\n# Brief");
  });
  test("typed marks stay text", () => {
    expect(withLetterhead("x", letterhead({ ...NO_DETAILS, business: "*A* [B](c)" }, "", DAY))).toContain("**\\*A\\* \\[B\\](c)**");
  });
});

test("only PNG and SVG data is accepted as a logo", () => {
  const ok = (logo: string) => DetailsSchema.safeParse({ ...NO_DETAILS, logo }).success;
  expect(ok(LOGO)).toBe(true);
  expect(ok("data:image/svg+xml;base64,PHN2Zy8+")).toBe(true);
  expect(ok("https://example.com/logo.png")).toBe(false);
  expect(ok("data:text/html;base64,PHN2Zy8+")).toBe(false);
  expect(ok(`data:image/png;base64,${"A".repeat(300_000)}`)).toBe(false);
});
