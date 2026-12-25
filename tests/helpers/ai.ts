import { readFileSync } from "node:fs";
import path from "node:path";
import { ProviderError, type Provider, type ProviderRequest } from "@/lib/ai/types";
import { ModelOutputSchema } from "@/lib/schemas";
import type { ModelOutput } from "@/lib/types";

/** The hand-written answer for a fixture, in the shape a model must return. */
export function recordedOutput(id: string): ModelOutput {
  return ModelOutputSchema.parse(JSON.parse(readFileSync(path.resolve("tests/fixtures/recorded", `${id}.json`), "utf8")));
}

/** A provider that gives these answers in order (the last one repeats). Errors are thrown. */
export function fakeProvider(...answers: unknown[]): Provider & { calls: ProviderRequest[] } {
  const calls: ProviderRequest[] = [];
  return {
    name: "gemini",
    model: "fake-model",
    calls,
    async generate(req) {
      calls.push(req);
      const next = answers[Math.min(calls.length, answers.length) - 1];
      if (next instanceof ProviderError) throw next;
      return { json: next };
    },
  };
}
