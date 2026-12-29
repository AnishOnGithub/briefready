import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { hinglishRemovals } from "@/lib/removals";

const NOW = () => Date.parse("2026-12-29T06:00:00Z");
const read = (text: string, reply: string) => analyze({ text, reply }, { provider: null, now: NOW });

describe("a reply that takes something back", () => {
  it.each(["We don't need the blog any more.", "blog ki zarurat nahi hai", "blog rehne do"])("“%s” reopens the blog", async (reply) => {
    const blog = (await read("Website for my clinic with a contact form and a blog.", reply)).items.find((i) => i.quote === "blog")!;
    expect(blog.label).toBe("unclear");
    expect(blog.reason).toContain("The reply takes this back");
  });
  it("leaves the rest as it was", async () => expect((await read("Website for my clinic with a contact form and a blog.", "blog hata do")).items.find((i) => i.quote === "contact form")?.label).toBe("confirmed"));
  it("“book and cancel” takes nothing back", () => expect(hinglishRemovals("Members can book classes and cancel.")).toEqual([]));
});
