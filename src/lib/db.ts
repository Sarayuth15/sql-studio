import Dexie, { type EntityTable } from "dexie";
import type { DialectId } from "@/types/sql";
import type { SchemaProject } from "@/schemas/schema-project";

/**
 * Local persistence (IndexedDB via Dexie). Everything stays in this browser.
 * No credentials or connection strings are ever stored.
 */

export interface SnippetRecord {
  id: string;
  title: string;
  description: string;
  sql: string;
  dialect: DialectId;
  folderId: string | null;
  tags: string[];
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface FolderRecord {
  id: string;
  name: string;
  createdAt: number;
}

export interface EditorTabRecord {
  id: string;
  title: string;
  sql: string;
  dialect: DialectId;
  order: number;
  updatedAt: number;
}

export interface HistoryRecord {
  id: string;
  sql: string;
  source: "editor" | "playground" | "learning";
  executedAt: number;
  durationMs: number;
  ok: boolean;
  error: string | null;
  rowCount: number;
}

export type SchemaProjectRecord = SchemaProject;

export interface KeyValueRecord {
  key: string;
  value: unknown;
}

export class SqlStudioDatabase extends Dexie {
  snippets!: EntityTable<SnippetRecord, "id">;
  folders!: EntityTable<FolderRecord, "id">;
  editorTabs!: EntityTable<EditorTabRecord, "id">;
  history!: EntityTable<HistoryRecord, "id">;
  schemaProjects!: EntityTable<SchemaProjectRecord, "id">;
  kv!: EntityTable<KeyValueRecord, "key">;

  constructor(name = "sql-studio") {
    super(name);
    this.version(1).stores({
      snippets: "id, title, folderId, favorite, updatedAt, *tags",
      folders: "id, name",
      editorTabs: "id, order",
      history: "id, executedAt, source",
      schemaProjects: "id, name, updatedAt",
      kv: "key",
    });
  }
}

let instance: SqlStudioDatabase | null = null;

export function getDb(): SqlStudioDatabase {
  if (!instance) instance = new SqlStudioDatabase();
  return instance;
}

/** Testing hook: replace the singleton (e.g. with a fresh database name). */
export function setDbForTesting(db: SqlStudioDatabase | null) {
  instance = db;
}

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== "undefined" && indexedDB !== null;
  } catch {
    return false;
  }
}

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class StorageError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "StorageError";
  }
}

/** Run a storage operation and convert low-level failures into a readable StorageError. */
export async function withStorage<T>(action: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const quota = /quota/i.test(reason)
      ? " Browser storage is full; delete old data or export and clear it."
      : "";
    throw new StorageError(`Could not ${action}.${quota} (${reason})`, error);
  }
}

export async function clearAllData(): Promise<void> {
  const db = getDb();
  await withStorage("clear local data", () =>
    db.transaction(
      "rw",
      [db.snippets, db.folders, db.editorTabs, db.history, db.schemaProjects, db.kv],
      async () => {
        await Promise.all([
          db.snippets.clear(),
          db.folders.clear(),
          db.editorTabs.clear(),
          db.history.clear(),
          db.schemaProjects.clear(),
          db.kv.clear(),
        ]);
      },
    ),
  );
}
