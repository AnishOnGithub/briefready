import { describe, expect, test } from "vitest";
import { analyze } from "@/lib/analyze";
import { questionsToMessage } from "@/lib/brief";
import { withoutOurQuestions } from "@/lib/our-words";
import { buildQuestions } from "@/lib/questions";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const TEXT = "We need a website for our pottery studio with a contact form.";
const QUESTION = "Which pages do you need, for example home, about, services, contact?";
async function asked() {
  const r = await analyze({ text: TEXT }, { provider: null, now: () => NOW });
  return buildQuestions(r.items, r.projectType);
}
const confirmed = async (reply: string) => (await analyze({ text: TEXT, reply }, { provider: null, now: () => NOW })).items.filter((i) => i.origin === "reply" && i.label === "confirmed").map((i) => i.quote);

describe("our own questions in a pasted reply", () => {
  test("nothing in them counts as the client's words", async () => {
    const qs = await asked();
    // The answers give nothing away, so whatever is Confirmed came from the questions.
    const pasted = qs.map((q, i) => `${i + 1}. ${q.text}\nLet me check with my partner`).join("\n\n");
    expect((await confirmed(pasted)).length).toBeGreaterThan(3); // what went wrong before
    const said = withoutOurQuestions(pasted, qs.map((q) => q.text));
    expect(said).not.toContain("?");
    expect(await confirmed(said)).toEqual([]);
  });

  test("the whole message quoted by an email program goes, the answers stay", async () => {
    const qs = await asked();
    for (const tone of ["friendly", "formal"] as const) {
      const quoted = questionsToMessage(qs, tone).split("\n").map((l) => `> ${l}`);
      const at = quoted.findIndex((l) => l.includes("1. "));
      quoted.splice(at + 1, 0, "Home and shop, and we can spend £3,000.");
      expect(withoutOurQuestions(quoted.join("\n"), qs.map((q) => q.text))).toBe("Home and shop, and we can spend £3,000.");
      // Pasted without the marks: only the greeting's first word is left over.
      expect(withoutOurQuestions(questionsToMessage(qs, tone), qs.map((q) => q.text)).length).toBeLessThan(70);
    }
  });

  test.each([
    [`1. ${QUESTION} Home and shop`, "Home and shop"],
    [`Q1: ${QUESTION}\nA: Home and shop`, "A: Home and shop"],
    [`- ${QUESTION.toUpperCase()} - Home`, "Home"],
    [`*2) ${QUESTION}*\nHome`, "Home"],
  ])("%j", (pasted, left) => {
    expect(withoutOurQuestions(pasted, [QUESTION])).toBe(left);
  });

  test("curly or straight quotes in a question make no difference", () => {
    expect(withoutOurQuestions('What date do you mean by "soon"?\nMay', ["What date do you mean by “soon”?"])).toBe("May");
  });

  test.each(["Yes, 30 June.\n\nCan you also add a blog?", "1. Home\n2. Shop", "  Budget: £3,000  "])("a reply without our words is left exactly as it is: %j", (reply) => {
    expect(withoutOurQuestions(reply, [QUESTION])).toBe(reply);
  });

  test("a forwarded message that is quoted as a whole is still read", () => {
    expect(withoutOurQuestions("> The budget is £3,000", [QUESTION])).toBe("> The budget is £3,000");
  });

  test("only our questions: nothing is left", () => {
    expect(withoutOurQuestions(`1. ${QUESTION}`, [QUESTION])).toBe("");
  });
});
