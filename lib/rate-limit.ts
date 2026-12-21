/**
 * Basic in-memory rate limit: N requests per IP per sliding window.
 * On serverless hosts each instance keeps its own memory, so this is a guard
 * against accidental hammering, not a hard global limit (see Known limitations).
 */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private limit = 10,
    private windowMs = 60_000,
  ) {}

  /** Returns 0 if allowed, otherwise the seconds until the next request is allowed. */
  check(key: string, now = Date.now()): number {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return Math.max(1, Math.ceil((this.windowMs - (now - recent[0])) / 1000));
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.prune(now);
    return 0;
  }

  private prune(now: number) {
    for (const [k, v] of this.hits) if (v.every((t) => now - t >= this.windowMs)) this.hits.delete(k);
  }
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
}
