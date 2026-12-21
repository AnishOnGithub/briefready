import { describe, expect, it } from "vitest";
import { demoOutputFor } from "@/lib/demo-data";
import { ModelOutputSchema } from "@/lib/schemas";
import { SAMPLES } from "@/lib/samples";

describe("demo data", () => {
  it("exists for every sample, matches the model schema, and every quote is exact", () => {
    for (const s of SAMPLES) {
      const out = demoOutputFor(s.text);
      expect(out, s.id).not.toBeNull();
      expect(ModelOutputSchema.safeParse(out).success).toBe(true);
      for (const i of out!.items.filter((x) => x.label !== "missing")) {
        expect(s.text.includes(i.quote!), `${s.id}: ${i.quote}`).toBe(true);
      }
    }
  });
  it("does not match other text", () => {
    expect(demoOutputFor("something else")).toBeNull();
  });
});
