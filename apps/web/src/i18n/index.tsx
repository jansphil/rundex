// Hand-rolled i18n: locale detection (localStorage → browser → German default),
// a React context providing `t(key, params?)` with {placeholder} interpolation,
// and a language toggle. Zero dependencies.
//
// Dictionaries live in de.ts (source of truth for the Messages type) and en.ts
// (typed against Messages, so missing/extra keys fail the build).

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { de, type Messages } from "./de";
import { en } from "./en";

export type Locale = "de" | "en";

const dictionaries: Record<Locale, Messages> = { de, en };

const STORAGE_KEY = "rundex_lang";

/** Detect the initial locale: localStorage → browser language → German default. */
export function detectLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "de" || stored === "en") return stored;
  } catch {
    // localStorage unavailable (private mode, etc.) — fall through
  }
  const browser = navigator.language?.slice(0, 2).toLowerCase();
  if (browser === "de") return "de";
  if (browser === "en") return "en";
  return "de";
}

/** Replace {placeholder} tokens in a template with values from params. */
export function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in params ? String(params[key]) : match
  );
}

/** Look up a dot-notation key in a messages object. Returns the key itself if not found. */
function lookup(messages: unknown, key: string): string {
  const parts = key.split(".");
  let current: unknown = messages;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== "object") return key;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : key;
}

export interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children, initialLocale }: { children: ReactNode; initialLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale ?? detectLocale());

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // localStorage unavailable — state still updates for this session
    }
    document.documentElement.lang = next;
  }, []);

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      const template = lookup(dictionaries[locale], key);
      return interpolate(template, params);
    },
    [locale]
  );

  return <I18nContext.Provider value={{ locale, setLocale, t }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within <I18nProvider>");
  return ctx;
}
