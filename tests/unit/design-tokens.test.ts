import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8");
const block = (selector: string) => Object.fromEntries([...css.slice(css.indexOf(`\n${selector} {`)).split("\n}")[0].matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const themes = { light: block(":root"), dark: block('[data-theme="dark"]') };

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const LABELS = ["confirmed", "unclear", "missing"];
/** [text, background] */
const TEXT: [string, string][] = [
  ...["canvas", "surface", "subtle"].flatMap((bg): [string, string][] => [["fg", bg], ["muted", bg]]),
  ...["canvas", "surface", "accent-tint"].map((bg): [string, string] => ["accent", bg]),
  ["accent-fg", "accent"],
  ["accent-fg", "accent-hover"],
  ...LABELS.flatMap((l): [string, string][] => [[l, "canvas"], [l, "surface"], [l, `${l}-tint`], ["fg", `${l}-tint`], ["fg", `${l}-mark`], ["muted", `${l}-tint`]]),
];
const SHAPES: [string, string][] = [["field", "surface"], ["field", "canvas"], ["accent", "canvas"], ["confirmed", "surface"], ["unclear-solid", "surface"], ["missing", "surface"]];

describe.each(Object.entries(themes))("%s theme", (_name, t) => {
  it.each(TEXT)("%s on %s is at least 4.5:1", (a, b) => expect(contrast(t[a], t[b])).toBeGreaterThanOrEqual(4.5));
  it.each(SHAPES)("%s on %s is at least 3:1", (a, b) => expect(contrast(t[a], t[b])).toBeGreaterThanOrEqual(3));
});
