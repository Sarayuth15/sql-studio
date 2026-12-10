"use client";

import { useSyncExternalStore } from "react";
import type { SqlJsStatic } from "sql.js";
import { PlaygroundEngine, type ExecutionResult, type TableInfo } from "./engine";

/**
 * One shared in-browser database for the whole app, so the Editor, Playground,
 * Query Builder and Learning Center all see the same sample data.
 */

export type EngineStatus = "idle" | "loading" | "ready" | "error";

interface EngineSnapshot {
  status: EngineStatus;
  error: string | null;
  /** Increments whenever the database contents may have changed. */
  version: number;
}

let snapshot: EngineSnapshot = { status: "idle", error: null, version: 0 };
const listeners = new Set<() => void>();
let engine: PlaygroundEngine | null = null;
let initPromise: Promise<PlaygroundEngine> | null = null;
let sqlJsPromise: Promise<SqlJsStatic> | null = null;

function loadSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = import("sql.js")
      .then(({ default: initSqlJs }) =>
        initSqlJs({ locateFile: (file: string) => `/vendor/sqljs/${file}` }),
      )
      .catch((error: unknown) => {
        sqlJsPromise = null;
        throw error;
      });
  }
  return sqlJsPromise;
}

function emit(next: Partial<EngineSnapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const SERVER_SNAPSHOT: EngineSnapshot = { status: "idle", error: null, version: 0 };

export function useEngineState(): EngineSnapshot {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => SERVER_SNAPSHOT,
  );
}

export function getEngine(): Promise<PlaygroundEngine> {
  if (engine?.ready) return Promise.resolve(engine);
  if (!initPromise) {
    emit({ status: "loading", error: null });
    initPromise = (async () => {
      const instance = new PlaygroundEngine(loadSqlJs);
      await instance.init();
      engine = instance;
      emit({ status: "ready", version: snapshot.version + 1 });
      return instance;
    })().catch((error: unknown) => {
      initPromise = null;
      const message = error instanceof Error ? error.message : String(error);
      emit({ status: "error", error: `Could not start the in-browser SQLite engine: ${message}` });
      throw error;
    });
  }
  return initPromise;
}

export async function executeSql(sql: string): Promise<ExecutionResult> {
  const instance = await getEngine();
  const result = instance.execute(sql);
  emit({ version: snapshot.version + 1 });
  return result;
}

export async function resetDatabase(mode: "sample" | "empty" = "sample"): Promise<void> {
  const instance = await getEngine();
  if (mode === "sample") instance.loadSampleDatabase();
  else instance.loadEmptyDatabase();
  emit({ version: snapshot.version + 1 });
}

export async function listTables(): Promise<TableInfo[]> {
  const instance = await getEngine();
  return instance.listTables();
}

export async function exportDatabaseFile(): Promise<Uint8Array> {
  const instance = await getEngine();
  return instance.exportDatabase();
}

/**
 * Run SQL on a fresh, throw-away copy of the sample database. Used by the
 * Learning Center so lesson examples never change the shared playground data.
 */
export async function executeIsolated(sql: string): Promise<ExecutionResult> {
  const instance = new PlaygroundEngine(loadSqlJs);
  await instance.init();
  try {
    return instance.execute(sql);
  } finally {
    instance.close();
  }
}
