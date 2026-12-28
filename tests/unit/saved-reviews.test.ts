import { beforeEach, describe, expect, test, vi } from "vitest";
import { analyze } from "@/lib/analyze";
import type { SessionState } from "@/lib/types";

const NOW = Date.parse("2026-12-28T12:00:00Z");
/** localStorage with room for `room` characters. */
function storage(room = Infinity) {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      const used = [...data].reduce((n, [key, val]) => n + (key === k ? 0 : val.length), 0);
      if (used + v.length > room) throw new DOMException("full", "QuotaExceededError");
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
  };
}
let store: ReturnType<typeof storage>;
async function fresh(room?: number) {
  vi.resetModules();
  store = storage(room);
  vi.stubGlobal("localStorage", store);
  return import("@/lib/saved-reviews");
}
beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  return () => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  };
});

const TEXT = "We need a website for our pottery studio. Budget £3,000. Write to mina@example.com or call +44 20 7946 0958.";
async function state(text = TEXT, redact = true): Promise<SessionState> {
  const r = await analyze({ text, redact }, { provider: null, now: () => NOW });
  return { v: 1, text, analysedText: text, result: r, items: r.items, projectType: r.projectType, redact };
}
const ABOUT = { title: "Website", percent: 20, alerts: 0 };

describe("reviews kept on this device", () => {
  test("off by default", async () => {
    const m = await fresh();
    expect(m.shelf.read()).toEqual({ keep: false, list: [] });
  });

  test("saved, listed newest first, and opened again as it was", async () => {
    const m = await fresh();
    m.setKeep(true);
    const s = await state();
    expect(m.saveReview("a", s, ABOUT)).toBe(true);
    vi.setSystemTime(NOW + 1000);
    m.saveReview("b", s, { ...ABOUT, title: "Second", alerts: 2 });
    expect(m.shelf.read().list.map((r) => [r.id, r.title, r.alerts])).toEqual([["b", "Second", 2], ["a", "Website", 0]]);
    expect(m.openReview("a")!.items).toEqual(s.items);
    expect(m.openReview("a")!.reviewId).toBe("a");
  });

  test("opening a review and saving it unchanged does not move it to the top", async () => {
    const m = await fresh();
    m.saveReview("a", await state(), ABOUT);
    vi.setSystemTime(NOW + 5000);
    m.saveReview("a", m.openReview("a")!, ABOUT);
    expect(m.shelf.read().list[0].at).toBe(NOW);
  });

  test("masked contacts are masked in storage, also in the text as typed", async () => {
    const m = await fresh();
    const s = { ...(await state()), reply: "Mail mina@example.com", threadRaw: "+44 20 7946 0958: hello", messages: [{ id: "m1", author: "client" as const, name: "+44 20 7946 0958", text: "mina@example.com" }] };
    m.saveReview("a", { ...s, analysedText: undefined, result: null, items: [] }, ABOUT);
    const all = [...store.data.values()].join("\n");
    expect(all).toContain("[email hidden]");
    expect(all).not.toMatch(/mina@|7946/);
  });

  test("with masking off, the text is kept as the user chose", async () => {
    const m = await fresh();
    m.saveReview("a", await state(TEXT, false), ABOUT);
    expect(m.openReview("a")!.text).toContain("mina@example.com");
  });

  test("a name given by the user stays; the automatic one follows the review", async () => {
    const m = await fresh();
    const s = await state();
    m.saveReview("a", s, ABOUT);
    m.saveReview("a", { ...s, reply: "x" }, { ...ABOUT, title: "Website: Shop" });
    expect(m.shelf.read().list[0].title).toBe("Website: Shop");
    m.renameReview("a", "  Mina’s site  ");
    m.saveReview("a", { ...s, reply: "y" }, ABOUT);
    expect(m.shelf.read().list[0].title).toBe("Mina’s site");
    m.renameReview("a", "   ");
    expect(m.shelf.read().list[0].title).toBe("Mina’s site");
  });

  test("twenty at most: the oldest goes, with its text", async () => {
    const m = await fresh();
    const s = await state();
    for (let i = 0; i < 21; i++) {
      vi.setSystemTime(NOW + i * 1000);
      m.saveReview(`r${i}`, s, ABOUT);
    }
    expect(m.shelf.read().list).toHaveLength(20);
    expect(m.openReview("r0")).toBeNull();
    expect(m.openReview("r1")).not.toBeNull();
    expect(store.data.size).toBe(21);
  });

  test("delete one, delete all: nothing of them is left", async () => {
    const m = await fresh();
    m.setKeep(true);
    const s = await state();
    for (const id of ["a", "b", "c"]) m.saveReview(id, s, ABOUT);
    m.deleteReview("b");
    expect(m.openReview("b")).toBeNull();
    m.deleteAllReviews();
    expect([...store.data.keys()]).toEqual(["briefready:reviews"]);
    expect(m.shelf.read()).toEqual({ keep: true, list: [] });
  });

  test("storage full: says no, keeps the older reviews and leaves no half review", async () => {
    const s = await state();
    const m = await fresh(JSON.stringify(s).length * 1.6);
    expect(m.setKeep(true)).toBe(true);
    expect(m.saveReview("a", s, ABOUT)).toBe(true);
    expect(m.saveReview("b", s, ABOUT)).toBe(false);
    expect(m.shelf.read().list.map((r) => r.id)).toEqual(["a"]);
    expect(m.openReview("a")).not.toBeNull();
    expect(m.openReview("b")).toBeNull();
  });

  test("storage blocked: the switch stays off and nothing throws", async () => {
    const m = await fresh();
    const no = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: no, setItem: no, removeItem: no });
    expect(m.setKeep(true)).toBe(false);
    expect(m.shelf.read().keep).toBe(false);
    expect(m.saveReview("a", await state(), ABOUT)).toBe(false);
    expect(m.openReview("a")).toBeNull();
    m.deleteReview("a");
    m.deleteAllReviews();
  });

  test("a damaged copy or list is ignored", async () => {
    const m = await fresh();
    store.data.set("briefready:review:a", '{"v":1,"text":5}');
    store.data.set("briefready:reviews", "{not json");
    expect(m.openReview("a")).toBeNull();
    expect(m.shelf.read()).toEqual({ keep: false, list: [] });
  });
});

describe("the title", () => {
  test("project type and first confirmed deliverable", async () => {
    const m = await fresh();
    const s = await state("We need a landing page for our bakery in London. Budget £900.");
    expect(m.reviewTitle(s.projectType!, s.items)).toBe("Website: Landing page for a bakery");
    const app = await state("We need a mobile app for our dog walkers. Budget £9,000.");
    expect(m.reviewTitle(app.projectType!, app.items)).toBe("Mobile app for dog walkers");
    expect(m.reviewTitle("website", [])).toBe("Website");
  });
});
