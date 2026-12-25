import { COUNTRY_HEADER } from "@/lib/ai/region";
import { analyze } from "@/lib/analyze";
import { clientIp, RateLimiter } from "@/lib/rate-limit";
import { AnalyzeRequestSchema } from "@/lib/schemas";

// Node.js runtime (the default). Allow time for one model call plus one retry.
export const maxDuration = 60;

const limiter = new RateLimiter(10, 60_000);

function error(status: number, code: string, message: string, headers?: HeadersInit) {
  return Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/** Log-safe: lengths, timings and codes only. Request text is never logged. */
function log(event: Record<string, unknown>) {
  console.info(JSON.stringify({ at: new Date().toISOString(), ...event }));
}

export async function POST(request: Request) {
  const retryAfter = limiter.check(clientIp(request.headers));
  if (retryAfter > 0) {
    log({ event: "rate_limited" });
    return error(429, "rate_limited", `Too many requests. Please wait ${retryAfter} seconds and try again.`, {
      "Retry-After": String(retryAfter),
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, "invalid_json", "The request body must be JSON.");
  }

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return error(400, "invalid_request", parsed.error.issues[0]?.message ?? "Invalid request.");
  }

  try {
    const result = await analyze(parsed.data, { log, country: request.headers.get(COUNTRY_HEADER) });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    log({ event: "analyze_failed", error: e instanceof Error ? e.name : "unknown" });
    return error(500, "internal_error", "Something went wrong on our side while building the review. Please try again.");
  }
}
