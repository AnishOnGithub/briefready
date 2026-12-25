import { createHash } from "node:crypto";
import type { ModelOutput } from "../types";

/**
 * Remembers a few recent answers so pressing Analyse twice on the same text does not spend quota.
 * In memory only, per server instance, and gone after ten minutes. Keyed by a hash, so the request
 * text itself is not kept (the answer does contain quotes from it).
 */
export const CACHE_TTL_MS = 10 * 60_000;
const MAX_ENTRIES = 50;

export class AnswerCache {
  private entries = new Map<string, { at: number; output: ModelOutput }>();

  static key(...parts: string[]): string {
    return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
  }

  get(key: string, now = Date.now()): ModelOutput | undefined {
    this.dropExpired(now);
    return this.entries.get(key)?.output;
  }

  set(key: string, output: ModelOutput, now = Date.now()): void {
    this.dropExpired(now);
    this.entries.set(key, { at: now, output });
    // Do not keep it longer just because nobody asks again. unref: never holds the process open.
    setTimeout(() => this.dropExpired(Date.now()), CACHE_TTL_MS + 1_000).unref();
    for (const oldest of this.entries.keys()) {
      if (this.entries.size <= MAX_ENTRIES) break;
      this.entries.delete(oldest);
    }
  }

  private dropExpired(now: number) {
    for (const [k, e] of this.entries) if (now - e.at >= CACHE_TTL_MS) this.entries.delete(k);
  }
}
