import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { analyze } from "../lib/analyze";
import { scopeRisk, SIGNS, type RiskLevel } from "../lib/risk";
import { FIXTURES_DIR, REF_TIME } from "./fixtures";

const RiskFixtureSchema = z.strictObject({ id: z.string(), text: z.string(), level: z.enum(["low", "medium", "high"]), signs: z.array(z.enum(SIGNS)), note: z.string().optional() });
export type RiskFixture = z.infer<typeof RiskFixtureSchema>;
export const loadRisk = (): RiskFixture[] => z.array(RiskFixtureSchema).parse(JSON.parse(readFileSync(path.join(FIXTURES_DIR, "risk/requests.json"), "utf8")));

export interface RiskScore {
  fixture: RiskFixture;
  level: RiskLevel;
  signs: string[];
}
/** Scope risk of the rule-based review of a request. */
export async function scoreRisk(fixture: RiskFixture): Promise<RiskScore> {
  const r = await analyze({ text: fixture.text }, { provider: null, now: () => REF_TIME });
  const risk = scopeRisk(fixture.text, r.items, r.projectType);
  return { fixture, level: risk.level, signs: risk.signs.map((s) => s.key) };
}
