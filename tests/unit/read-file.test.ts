import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { joinLines, MAX_FILE, readFile, type Piece } from "@/lib/read-file";

const fixture = (name: string) => new File([readFileSync(`tests/fixtures/files/${name}`)], name);
const text = async (f: File) => {
  const r = await readFile(f);
  if ("problem" in r) throw new Error(r.problem);
  return r.text;
};
const problem = async (f: File) => (await readFile(f) as { problem: string }).problem;
const FIRST = "Hello, we run a small pottery studio and need a website with a contact form and a gallery of our work. We would like people to be able to book a place on our weekend classes and pay online.";
const LINES = ["Launch by 30 June 2027", "Budget £3,000", "We will write the text ourselves"];

describe("text out of a file", () => {
  test("txt and md: as written", async () => {
    expect(await text(fixture("request.txt"))).toBe([FIRST, "", ...LINES].join("\n"));
    expect(await text(fixture("request.md"))).toBe(["# New website", "", FIRST, "", ...LINES.map((l) => `- ${l}`)].join("\n"));
  });
  test("docx: a paragraph a line, an empty one a gap", async () => {
    expect(await text(fixture("request.docx"))).toBe(["New website", FIRST, "", ...LINES].join("\n"));
  });
  test("pdf: wrapped lines become sentences again", async () => {
    const t = await text(fixture("request.pdf"));
    expect(t.split("\n").filter(Boolean)).toEqual(["New website", FIRST, ...LINES]);
  });
  test("the user is told to check the text", async () => {
    expect(await readFile(fixture("request.docx"))).toMatchObject({ note: "Text added from request.docx. Check it before you analyse." });
  });
  test("a scan is called a scan", async () => {
    expect(await problem(fixture("scanned.pdf"))).toBe("This PDF has no text in it, so it is probably a scan. BriefReady can’t read text in pictures: please type or paste it.");
  });
  test("older encodings", async () => {
    expect(await text(new File([new Uint8Array([0x42, 0xa3, 0x33, 0x93])], "a.txt"))).toBe("B£3“");
    expect(await text(new File([new Uint8Array([0xff, 0xfe, 0x48, 0, 0x69, 0])], "a.TXT"))).toBe("Hi");
  });
  test.each([
    ["photo.png", "x", /^Only \.txt/],
    ["noending", "x", /^Only \.txt/],
    ["old.doc", "x", /^Old Word files/],
    ["empty.txt", " \n", /^This file is empty/],
    ["really-an-image.txt", "a\0b", /is not a text file/],
    ["broken.docx", "not a zip", /could not be read/],
    ["broken.pdf", "not a pdf", /could not be read/],
    ["large.txt", "x".repeat(MAX_FILE + 1), /larger than 2 MB/],
  ])("%s is refused with a reason", async (name, body, reason) => {
    expect(await problem(new File([body], name))).toMatch(reason);
  });
});

test("lines of a PDF: list marks, short lines and gaps are kept apart", () => {
  const line = (str: string, y: number, width: number, height = 10): Piece => ({ str, eol: true, x: 50, y, width, height });
  expect(joinLines([line("Our big plan", 700, 200, 20), line("We need a shop that is", 680, 450), line("open all day.", 668, 100), line("- a long first point up to the edge", 656, 450), line("- a second", 644, 90), line("Bye", 600, 30)])).toBe(
    "Our big plan\nWe need a shop that is open all day.\n- a long first point up to the edge\n- a second\n\nBye",
  );
  expect(joinLines([])).toBe("");
});
