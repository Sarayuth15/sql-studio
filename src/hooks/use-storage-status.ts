"use client";

import { useSyncExternalStore } from "react";
import { getDb, isIndexedDbAvailable } from "@/lib/db";

export type StorageStatus = "checking" | "available" | "unavailable";

interface StorageState {
  status: StorageStatus;
  error: string | null;
}

const CHECKING: StorageState = { status: "checking", error: null };
let state: StorageState = CHECKING;
let started = false;
const listeners = new Set<() => void>();

function finish(next: StorageState) {
  state = next;
  listeners.forEach((l) => l());
}

function start() {
  if (started) return;
  started = true;
  if (!isIndexedDbAvailable()) {
    finish({ status: "unavailable", error: "IndexedDB is not available in this browser." });
    return;
  }
  getDb()
    .open()
    .then(() => finish({ status: "available", error: null }))
    .catch((error: unknown) =>
      finish({
        status: "unavailable",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}

/** Checks once whether IndexedDB can be opened (it fails in some private browsing modes). */
export function useStorageStatus(): StorageState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => CHECKING,
  );
}
