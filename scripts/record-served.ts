/**
 * npx tsx scripts/record-served.ts <site> [--rpm 8]
 *
 * Send every test request to a running copy of BriefReady and save the reviews it returns in
 * tests/fixtures/served/<model>/. This measures the AI review without the key on this machine: the
 * copy holds it. For a copy behind a login, put its cookie in SITE_COOKIE. Reviews that fell back to the rules are never saved. Run it again to fill gaps.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AnalysisResult } from "../lib/types";
import { FIXTURES_DIR, loadFixtures, messagesOf } from "./fixtures";

/** One review as the site returned it. */
export interface Served {
  kind: "served";
  model: string;
  /** When it was asked: relative dates such as "in two weeks" count from here. */
  at: string;
  text: string;
  result: AnalysisResult;
  /** Token counts, added from the site's own log afterwards: the site does not send them. */
  usage?: { inputTokens: number; outputTokens: number };
}

export const SERVED_DIR = path.join(FIXTURES_DIR, "served");
const TRIES = 4;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const site = process.argv[2];
  if (!site?.startsWith("http")) throw new Error("Give the address of a running copy.");
  const rpm = Number(process.argv[process.argv.indexOf("--rpm") + 1]) || 8;
  const cookie: Record<string, string> = process.env.SITE_COOKIE ? { Cookie: process.env.SITE_COOKIE } : {};
  const { model } = await (await fetch(new URL("/api/health", site), { headers: cookie })).json();
  const dir = path.join(SERVED_DIR, String(model).replace(/[^\w.-]/g, "_"));
  mkdirSync(dir, { recursive: true });

  const left: string[] = [];
  let asked = 0;
  let failed = 0;
  for (const f of loadFixtures()) {
    const file = path.join(dir, `${f.id}.json`);
    if (existsSync(file) && JSON.parse(readFileSync(file, "utf8")).text === f.text) continue;
    let saved = false;
    for (let n = 0; n < TRIES && !saved; n++) {
      const started = Date.now();
      asked++;
      const res = await fetch(new URL("/api/analyze", site), { method: "POST", headers: { "Content-Type": "application/json", ...cookie }, body: JSON.stringify({ text: f.me ? "" : f.text, messages: messagesOf(f), redact: f.redact }) });
      const result: AnalysisResult | null = res.ok ? await res.json() : null;
      if (result?.meta.mode === "full") {
        const served: Served = { kind: "served", model, at: new Date(started).toISOString(), text: f.text, result };
        writeFileSync(file, `${JSON.stringify(served, null, 2)}\n`);
        saved = true;
        console.log(`saved ${f.id} (${result.meta.ms} ms)`);
      } else {
        failed++;
        console.log(`${f.id}: ${res.status} ${result?.meta.fallback ?? ""}`);
      }
      await wait(Math.max(0, started + 60_000 / rpm - Date.now()) + (saved ? 0 : 15_000 * n));
    }
    if (!saved) left.push(f.id);
  }
  console.log(`${asked} requests, ${failed} without an AI review.`);
  console.log(left.length ? `Not saved: ${left.join(", ")}` : "All saved.");
  if (left.length) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("record-served.ts")) void main();
