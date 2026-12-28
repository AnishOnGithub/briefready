/**
 * Text out of a file, read in the browser. The file itself goes nowhere: only its text lands in the
 * input box, for the user to check. The Word and PDF readers are large, so each is fetched the first
 * time such a file is chosen.
 */
export const MAX_FILE = 2 * 1024 * 1024;
export const ACCEPT = ".txt,.md,.docx,.pdf";
/** More than this is no project request, and would only slow the page down. */
const MAX_TEXT = 100_000;

export type FileText = { text: string; note: string } | { problem: string };

const NO_OCR = "BriefReady can’t read text in pictures: please type or paste it.";

export async function readFile(file: File): Promise<FileText> {
  const kind = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  if (kind === "doc") return { problem: "Old Word files (.doc) can’t be read. Save it as .docx, or paste the text." };
  if (!["txt", "md", "docx", "pdf"].includes(kind)) return { problem: "Only .txt, .md, .docx and .pdf files can be read." };
  if (file.size > MAX_FILE) return { problem: "This file is larger than 2 MB. Paste the text instead." };
  try {
    const data = await file.arrayBuffer();
    if (kind === "pdf") return await fromPdf(data, file.name);
    const text = kind === "docx" ? await fromDocx(data) : fromPlain(data);
    if (text === null) return { problem: `${file.name} is not a text file.` };
    if (!text) return { problem: kind === "docx" ? `There is no text in this Word file. ${NO_OCR}` : "This file is empty." };
    return done(text, file.name);
  } catch {
    return { problem: `${file.name} could not be read. It may be damaged: paste the text instead.` };
  }
}

function done(text: string, name: string, more = ""): FileText {
  const cut = text.length > MAX_TEXT;
  return { text: text.slice(0, MAX_TEXT), note: `Text added from ${name}. Check it before you analyse.${more}${cut ? " Only the first part was added: the file is very long." : ""}` };
}

const tidy = (s: string) => s.replace(/\r\n?/g, "\n").replace(/[ \t\u00a0]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();

function fromPlain(data: ArrayBuffer): string | null {
  const [a, b] = new Uint8Array(data);
  const utf16 = a === 0xff && b === 0xfe ? "utf-16le" : a === 0xfe && b === 0xff ? "utf-16be" : undefined;
  let text: string;
  try {
    text = new TextDecoder(utf16 ?? "utf-8", { fatal: true }).decode(data);
  } catch {
    // Older Windows programs save "£" and curly quotes this way.
    text = new TextDecoder("windows-1252").decode(data);
  }
  return text.includes("\0") ? null : tidy(text);
}

async function fromDocx(arrayBuffer: ArrayBuffer): Promise<string> {
  const { default: mammoth } = await import("mammoth/mammoth.browser.min.js");
  const { value } = await mammoth.extractRawText({ arrayBuffer });
  // Every paragraph ends in two line breaks, and an empty one adds two more.
  return tidy(value.replace(/\n{2,}/g, (m) => (m.length > 2 ? "\n\n" : "\n")));
}

async function fromPdf(data: ArrayBuffer, name: string): Promise<FileText> {
  // The build for older browsers too: this reader is used rarely, and should then work.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const port = typeof Worker === "undefined" ? null : new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
  const worker = port ? pdfjs.PDFWorker.create({ port }) : undefined;
  const task = pdfjs.getDocument({ data: new Uint8Array(data), worker, disableFontFace: true, verbosity: 0 });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    let empty = 0;
    let length = 0;
    for (let n = 1; n <= pdf.numPages && length <= MAX_TEXT; n++) {
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      const text = tidy(joinLines(items.flatMap((i) => ("str" in i ? [{ str: i.str, eol: i.hasEOL, x: i.transform[4], y: i.transform[5], width: i.width, height: i.height }] : []))));
      if (text) pages.push(text);
      else empty++;
      length += text.length;
      page.cleanup();
    }
    if (pages.length === 0) return { problem: `This PDF has no text in it, so it is probably a scan. ${NO_OCR}` };
    return done(pages.join("\n\n"), name, empty ? ` ${empty === 1 ? "1 page has" : `${empty} pages have`} no text, probably a scan, and ${empty === 1 ? "is" : "are"} left out.` : "");
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") return { problem: "This PDF is locked with a password. Paste the text instead." };
    throw e;
  } finally {
    await task.destroy();
    worker?.destroy();
    port?.terminate();
  }
}

export interface Piece {
  str: string;
  eol: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A PDF knows lines, not sentences. A line that runs to the right edge goes on in the next one, so
 * the two are joined; a short line, a list mark or a gap ends it.
 */
export function joinLines(pieces: Piece[]): string {
  const lines: { text: string; end: number; y: number; height: number }[] = [];
  let open = false;
  for (const p of pieces) {
    if (!open) lines.push({ text: "", end: 0, y: p.y, height: 0 });
    open = true;
    const line = lines[lines.length - 1];
    line.text += p.str;
    if (p.str.trim()) {
      line.end = Math.max(line.end, p.x + p.width);
      line.height = Math.max(line.height, p.height);
      line.y = p.y;
    }
    if (p.eol) open = false;
  }
  const full = lines.filter((l) => l.text.trim());
  const edge = Math.max(0, ...full.map((l) => l.end));
  return full.reduce((out, line, i) => {
    const before = full[i - 1];
    const text = line.text.trim();
    if (!before) return text;
    const gap = before.y - line.y;
    if (gap > before.height * 2 || gap < 0) return `${out}\n\n${text}`;
    const wraps = before.end > edge * 0.85 && Math.abs(before.height - line.height) < 1 && !/^(?:[-•*–▪●◦]|\d{1,2}[.)])\s/.test(text);
    return `${out}${wraps ? " " : "\n"}${text}`;
  }, "");
}
