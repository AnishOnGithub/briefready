import { describe, expect, it } from "vitest";
import { deadlinePhrase, extractDates } from "@/lib/dates";

const REF = new Date("2026-12-21T12:00:00Z");

describe("extractDates", () => {
  it("extracts a specific date with exact offsets", () => {
    const t = "We'd like the app live before 1 March 2027.";
    const [d] = extractDates(t, REF);
    expect(d.iso).toBe("2027-03-01");
    expect(d.specific).toBe(true);
    expect(d.relative).toBe(false);
    expect(t.slice(d.span.start, d.span.end)).toBe(d.text);
  });

  it("reads day/month order the UK way", () => {
    const [d] = extractDates("Deadline 03/02/2027", REF);
    expect(d.iso).toBe("2027-02-03");
  });

  it("flags relative dates", () => {
    const [d] = extractDates("Can we launch next Friday?", REF);
    expect(d.relative).toBe(true);
  });

  it("finds nothing in text without dates", () => {
    expect(extractDates("Build a modern website quickly", REF)).toHaveLength(0);
  });

  it("includes the deadline word in the phrase", () => {
    const t = "live before 1 March 2027";
    const [d] = extractDates(t, REF);
    expect(deadlinePhrase(t, d).quote).toBe("before 1 March 2027");
  });

  it("a month-first date without a year is the next one, and not firm", () => {
    const [d] = extractDates("before March 15", REF);
    expect(d).toMatchObject({ iso: "2027-03-15", specific: false, noYear: true });
    expect(extractDates("March 15th, 2027", REF)[0]).toMatchObject({ iso: "2027-03-15", specific: true });
  });

  it("festivals suggest a date but are never firm; greetings are ignored", () => {
    expect(extractDates("Live before Diwali", REF)[0]).toMatchObject({ holiday: "Diwali", iso: "2027-10-29", specific: false });
    expect(extractDates("before Black Friday", REF)[0].iso).toBe("2027-11-26");
    expect(extractDates("Happy Diwali!", REF)).toEqual([]);
  });

  it("suggests no date for a festival outside the checked years", () => {
    expect(extractDates("before Holi", new Date("2027-06-01T12:00:00Z"))[0].iso).toBeUndefined();
  });
});
