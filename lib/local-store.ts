import type { ZodType } from "zod";

/**
 * One validated value in this browser's localStorage, shared by every component that reads it and by
 * other tabs. Storage can be full or blocked: `write` then says false, and the value lasts for this page.
 */
export function localStore<T>(key: string, schema: ZodType<T>, empty: T) {
  let cached: { raw: string | null; value: T } = { raw: null, value: empty };
  const listeners = new Set<() => void>();

  const read = (): T => {
    let raw: string | null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return cached.value;
    }
    if (raw === cached.raw) return cached.value;
    let value = empty;
    try {
      const parsed = schema.safeParse(JSON.parse(raw ?? "null"));
      if (parsed.success) value = parsed.data;
    } catch {
      /* tampered: start fresh */
    }
    cached = { raw, value };
    return value;
  };

  const write = (value: T): boolean => {
    const raw = JSON.stringify(value);
    let stored = true;
    try {
      localStorage.setItem(key, raw);
      cached = { raw, value };
    } catch {
      stored = false;
      let old: string | null = null;
      try {
        old = localStorage.getItem(key);
      } catch {
        /* blocked altogether */
      }
      // Remember what is stored next to the newer value, or the next read would bring the old one back.
      cached = { raw: old, value };
    }
    listeners.forEach((l) => l());
    return stored;
  };

  const subscribe = (l: () => void) => {
    listeners.add(l);
    window.addEventListener("storage", l);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", l);
    };
  };
  return { read, write, subscribe, empty: () => empty };
}
