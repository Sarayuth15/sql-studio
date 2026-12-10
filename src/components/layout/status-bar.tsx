"use client";

import { Circle, HardDrive, Lock } from "lucide-react";
import { APP_VERSION } from "@/config/navigation";
import { getDialect } from "@/config/dialects";
import { useEngineState } from "@/features/playground/engine-store";
import { usePreferences } from "@/hooks/use-preferences";
import { useStorageStatus } from "@/hooks/use-storage-status";
import { cn } from "@/lib/utils";

const ENGINE_LABEL = {
  idle: "SQLite engine: not loaded",
  loading: "SQLite engine: loading…",
  ready: "SQLite engine: ready",
  error: "SQLite engine: error",
} as const;

export function StatusBar() {
  const engine = useEngineState();
  const storage = useStorageStatus();
  const [prefs] = usePreferences();

  return (
    <footer
      aria-label="Status bar"
      className="bg-sidebar text-muted-foreground flex h-7 shrink-0 items-center gap-4 overflow-x-auto border-t px-3 text-[11px] whitespace-nowrap"
    >
      <span className="flex items-center gap-1.5" title={engine.error ?? undefined}>
        <Circle
          className={cn(
            "size-2 fill-current",
            engine.status === "ready" && "text-success",
            engine.status === "loading" && "text-warning",
            engine.status === "error" && "text-destructive",
          )}
          aria-hidden
        />
        {ENGINE_LABEL[engine.status]}
      </span>
      <span className="flex items-center gap-1.5" title={storage.error ?? undefined}>
        <HardDrive className="size-3" aria-hidden />
        {storage.status === "available"
          ? "Local storage: IndexedDB"
          : storage.status === "checking"
            ? "Local storage: checking…"
            : "Local storage unavailable — changes will not persist"}
      </span>
      <span className="hidden items-center gap-1.5 sm:flex">
        <Lock className="size-3" aria-hidden />
        All SQL stays in this browser
      </span>
      <span className="ml-auto">Default dialect: {getDialect(prefs.defaultDialect).label}</span>
      <span>v{APP_VERSION}</span>
    </footer>
  );
}
