import { z } from "zod";
import { ModelOutputSchema } from "../schemas";

type Json = Record<string, unknown>;

/**
 * Gemini accepts a subset of JSON Schema. Zod writes two things differently: a nullable string as
 * anyOf [string, null], and a union of literals as anyOf [const 1, const 2, ...].
 */
export function simplify(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(simplify);
  if (typeof node !== "object" || node === null) return node;
  const { $schema: _drop, anyOf, ...rest } = node as Json & { anyOf?: Json[] };
  void _drop;
  if (anyOf) {
    if (anyOf.every((o) => typeof o.const === "number")) return { ...rest, type: "integer", enum: anyOf.map((o) => o.const) };
    const real = anyOf.filter((o) => o.type !== "null");
    if (real.length !== 1) throw new Error("Unsupported union in the model output schema");
    const one = simplify(real[0]) as Json;
    return { ...one, ...rest, type: real.length < anyOf.length ? [one.type, "null"] : one.type };
  }
  return Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, k === "enum" || k === "required" ? v : simplify(v)]));
}

let cached: unknown;
/** The same output shape every provider must return, as Gemini's response schema. */
export const geminiSchema = () => (cached ??= simplify(z.toJSONSchema(ModelOutputSchema)));
