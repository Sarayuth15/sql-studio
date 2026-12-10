"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePreferences } from "./use-preferences";

function subscribeSystem(listener: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

/** Resolved theme ("light" | "dark") following the user's preference and the OS setting. */
export function useResolvedTheme(): "light" | "dark" {
  const [prefs] = usePreferences();
  const systemDark = useSyncExternalStore(
    subscribeSystem,
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  );
  if (prefs.theme === "system") return systemDark ? "dark" : "light";
  return prefs.theme;
}

/** Keeps the `dark` class on <html> in sync with the resolved theme. */
export function useApplyTheme() {
  const theme = useResolvedTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
  }, [theme]);
  return theme;
}
