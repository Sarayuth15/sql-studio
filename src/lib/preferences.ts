import { z } from "zod";
import { dialectSchema } from "@/schemas/common";

/** Simple UI preferences kept in localStorage. Never contains credentials. */
export const preferencesSchema = z.object({
  theme: z.enum(["light", "dark", "system"]).catch("system"),
  defaultDialect: dialectSchema.catch("postgresql"),
  editorFontSize: z.number().int().min(10).max(24).catch(14),
  editorTabSize: z.union([z.literal(2), z.literal(4)]).catch(2),
  editorWordWrap: z.boolean().catch(false),
  editorMinimap: z.boolean().catch(false),
  editorTheme: z.enum(["auto", "light", "dark"]).catch("auto"),
  confirmDestructive: z.boolean().catch(true),
  keywordCase: z.enum(["preserve", "upper", "lower"]).catch("upper"),
});

export type Preferences = z.infer<typeof preferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system",
  defaultDialect: "postgresql",
  editorFontSize: 14,
  editorTabSize: 2,
  editorWordWrap: false,
  editorMinimap: false,
  editorTheme: "auto",
  confirmDestructive: true,
  keywordCase: "upper",
};

export const PREFERENCES_KEY = "sql-studio.preferences";
export const THEME_KEY = "sql-studio.theme";

export function parsePreferences(raw: string | null): Preferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const parsed = preferencesSchema.safeParse({ ...DEFAULT_PREFERENCES, ...JSON.parse(raw) });
    return parsed.success ? parsed.data : DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

let cached: Preferences | null = null;
let cachedRaw: string | null = null;
const listeners = new Set<() => void>();

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(PREFERENCES_KEY);
  } catch {
    return null;
  }
}

export function getPreferences(): Preferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  const raw = readRaw();
  if (cached && raw === cachedRaw) return cached;
  cachedRaw = raw;
  cached = parsePreferences(raw);
  return cached;
}

/** Returns false when localStorage is unavailable (e.g. blocked storage). */
export function setPreferences(update: Partial<Preferences>): boolean {
  const next = preferencesSchema.parse({ ...getPreferences(), ...update });
  let persisted = true;
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(PREFERENCES_KEY, raw);
    window.localStorage.setItem(THEME_KEY, next.theme);
    cachedRaw = raw;
  } catch {
    persisted = false;
    cachedRaw = null;
  }
  cached = next;
  listeners.forEach((l) => l());
  return persisted;
}

export function resetPreferences(): void {
  try {
    window.localStorage.removeItem(PREFERENCES_KEY);
    window.localStorage.removeItem(THEME_KEY);
  } catch {
    // ignore
  }
  cached = DEFAULT_PREFERENCES;
  cachedRaw = null;
  listeners.forEach((l) => l());
}

export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === PREFERENCES_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
