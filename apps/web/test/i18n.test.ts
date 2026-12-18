import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { detectLocale, interpolate } from "../src/i18n";
import { de } from "../src/i18n/de";
import { en } from "../src/i18n/en";

describe("detectLocale", () => {
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => { store[key] = value; },
      removeItem: (key: string) => { delete store[key]; },
      clear: () => { store = {}; },
    });
    vi.stubGlobal("navigator", { language: "en-US" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the stored locale when localStorage has a valid value", () => {
    store["rundex_lang"] = "en";
    expect(detectLocale()).toBe("en");
  });

  it("returns German when localStorage has German", () => {
    store["rundex_lang"] = "de";
    expect(detectLocale()).toBe("de");
  });

  it("falls back to browser language when localStorage is empty", () => {
    vi.stubGlobal("navigator", { language: "de-DE" });
    expect(detectLocale()).toBe("de");
  });

  it("falls back to English browser language", () => {
    vi.stubGlobal("navigator", { language: "en-GB" });
    expect(detectLocale()).toBe("en");
  });

  it("defaults to German when browser language is neither de nor en", () => {
    vi.stubGlobal("navigator", { language: "fr-FR" });
    expect(detectLocale()).toBe("de");
  });

  it("ignores invalid localStorage values and falls back to browser", () => {
    store["rundex_lang"] = "fr";
    vi.stubGlobal("navigator", { language: "en-US" });
    expect(detectLocale()).toBe("en");
  });
});

describe("interpolate", () => {
  it("returns the template unchanged when no params are given", () => {
    expect(interpolate("Hello {name}")).toBe("Hello {name}");
  });

  it("replaces a single placeholder", () => {
    expect(interpolate("Hello {name}!", { name: "World" })).toBe("Hello World!");
  });

  it("replaces multiple placeholders", () => {
    expect(interpolate("{a} and {b}", { a: "1", b: "2" })).toBe("1 and 2");
  });

  it("handles numeric params", () => {
    expect(interpolate("Count: {n}", { n: 42 })).toBe("Count: 42");
  });

  it("leaves unknown placeholders intact", () => {
    expect(interpolate("Hello {name} and {unknown}", { name: "World" })).toBe("Hello World and {unknown}");
  });

  it("handles templates with no placeholders", () => {
    expect(interpolate("No placeholders here", { unused: "value" })).toBe("No placeholders here");
  });
});

describe("dictionary parity", () => {
  it("de and en have identical key structures", () => {
    function keys(obj: unknown, prefix = ""): string[] {
      if (obj === null || typeof obj !== "object") return [prefix];
      return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
        keys(v, prefix ? `${prefix}.${k}` : k)
      );
    }
    const deKeys = keys(de).sort();
    const enKeys = keys(en).sort();
    expect(enKeys).toEqual(deKeys);
  });

  it("every leaf value in de is a non-empty string", () => {
    function leaves(obj: unknown): string[] {
      if (typeof obj === "string") return [obj];
      if (obj === null || typeof obj !== "object") return [];
      return Object.values(obj as Record<string, unknown>).flatMap(leaves);
    }
    for (const leaf of leaves(de)) {
      expect(leaf.length).toBeGreaterThan(0);
    }
  });

  it("every leaf value in en is a non-empty string", () => {
    function leaves(obj: unknown): string[] {
      if (typeof obj === "string") return [obj];
      if (obj === null || typeof obj !== "object") return [];
      return Object.values(obj as Record<string, unknown>).flatMap(leaves);
    }
    for (const leaf of leaves(en)) {
      expect(leaf.length).toBeGreaterThan(0);
    }
  });
});
