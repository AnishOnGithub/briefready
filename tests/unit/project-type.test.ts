import { describe, expect, it } from "vitest";
import { detectProjectType, resolveProjectType } from "@/lib/project-type";
import { SAMPLES } from "@/lib/samples";

describe("detectProjectType", () => {
  it("detects each sample", () => {
    expect(detectProjectType(SAMPLES[0].text).type).toBe("website");
    expect(detectProjectType(SAMPLES[1].text).type).toBe("mobile_app");
    expect(detectProjectType(SAMPLES[2].text).type).toBe("design_branding");
  });

  it("does not call an app request branding because they already have a logo", () => {
    const g = detectProjectType("We already have a logo. We want an iOS and Android app.");
    expect(g.type).toBe("mobile_app");
  });

  it("returns other when nothing matches", () => {
    expect(detectProjectType("Can you help us with a thing?")).toMatchObject({ type: "other", confident: false });
  });

  it("uses the model only as a tie-breaker, and the user override always wins", () => {
    const confident = detectProjectType("We need a website. A website with a landing page.");
    expect(resolveProjectType(confident, "web_app", undefined)).toBe("website");
    const unsure = detectProjectType("Something for our customers");
    expect(resolveProjectType(unsure, "web_app", undefined)).toBe("web_app");
    expect(resolveProjectType(confident, "web_app", "content")).toBe("content");
  });
});
