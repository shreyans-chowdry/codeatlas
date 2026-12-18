"use client";
import { useEffect, useState } from "react";

export type ResolvedTheme = "light" | "dark";
export type ThemePreference = ResolvedTheme | "system";
const key = "codeatlas-theme";
let override: ThemePreference | undefined;

export function useTheme() {
  const [preference, setCurrent] = useState<ThemePreference>("system");
  const [resolved, setResolved] = useState<ResolvedTheme>("light");
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      let stored;
      try { stored = localStorage.getItem(key); } catch {}
      const choice = override ?? (stored === "light" || stored === "dark" ? stored : "system");
      const theme = choice === "system" ? (media.matches ? "dark" : "light") : choice;
      document.documentElement.dataset.theme = theme;
      setCurrent(choice);
      setResolved(theme);
    };
    update();
    media.addEventListener("change", update);
    window.addEventListener(key, update);
    window.addEventListener("storage", update);
    return () => {
      media.removeEventListener("change", update);
      window.removeEventListener(key, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  function setPreference(value: ThemePreference) {
    try { localStorage.setItem(key, value); override = undefined; } catch { override = value; }
    window.dispatchEvent(new Event(key));
  }
  return { preference, resolved, setPreference };
}
