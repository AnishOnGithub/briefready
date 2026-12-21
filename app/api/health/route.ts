import { connection } from "next/server";
import { getModelName, isAiConfigured } from "@/lib/config";

export async function GET() {
  await connection(); // read env at request time, never prerender
  return Response.json(
    { ok: true, aiConfigured: isAiConfigured(), model: isAiConfigured() ? getModelName() : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
