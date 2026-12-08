import { useEffect, useState } from "react";

// Dark/light mode (spec issue #18, user story 20): follows the system theme
// by default; the Profile tab toggle overrides it. The effective theme is
// exposed as data-theme on <html> so CSS variables switch both modes.

export type Theme = "system" | "light" | "dark";

const STORAGE_KEY = "rundex-theme";

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
    return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const effective = theme === "system" ? (mq.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.theme = effective;
    };
    apply();
    localStorage.setItem(STORAGE_KEY, theme);
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  return [theme, setTheme];
}

/** The theme label shown on the Profile tab toggle. */
export function themeLabel(theme: Theme): string {
  return theme === "system" ? "System" : theme === "dark" ? "Dark" : "Light";
}
