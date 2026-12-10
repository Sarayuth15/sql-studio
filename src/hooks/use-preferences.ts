"use client";

import { useSyncExternalStore } from "react";
import {
  DEFAULT_PREFERENCES,
  getPreferences,
  setPreferences,
  subscribePreferences,
  type Preferences,
} from "@/lib/preferences";

export function usePreferences(): [Preferences, (update: Partial<Preferences>) => boolean] {
  const prefs = useSyncExternalStore(
    subscribePreferences,
    getPreferences,
    () => DEFAULT_PREFERENCES,
  );
  return [prefs, setPreferences];
}
