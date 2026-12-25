import { connection } from "next/server";
import { health } from "@/lib/ai/provider";
import { COUNTRY_HEADER } from "@/lib/ai/region";

export async function GET(request: Request) {
  await connection(); // read env at request time, never prerender
  return Response.json(health(request.headers.get(COUNTRY_HEADER)), { headers: { "Cache-Control": "no-store" } });
}
