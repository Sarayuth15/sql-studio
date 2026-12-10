import { createId, getDb, withStorage, type EditorTabRecord } from "@/lib/db";
import type { DialectId } from "@/types/sql";

export const ACTIVE_TAB_KEY = "editor.activeTabId";
export const MAX_TABS = 30;

export async function listTabs(): Promise<EditorTabRecord[]> {
  return withStorage("load editor tabs", () => getDb().editorTabs.orderBy("order").toArray());
}

export async function getActiveTabId(): Promise<string | null> {
  const record = await withStorage("load editor state", () => getDb().kv.get(ACTIVE_TAB_KEY));
  return typeof record?.value === "string" ? record.value : null;
}

export async function setActiveTabId(id: string): Promise<void> {
  await withStorage("save editor state", () => getDb().kv.put({ key: ACTIVE_TAB_KEY, value: id }));
}

export async function createTab(input: {
  title?: string;
  sql?: string;
  dialect: DialectId;
  activate?: boolean;
}): Promise<EditorTabRecord> {
  const db = getDb();
  return withStorage("open a new tab", async () => {
    const count = await db.editorTabs.count();
    if (count >= MAX_TABS)
      throw new Error(`You can have at most ${MAX_TABS} editor tabs open. Close a tab first.`);
    const last = await db.editorTabs.orderBy("order").last();
    const tab: EditorTabRecord = {
      id: createId(),
      title: input.title?.trim() || `Query ${count + 1}`,
      sql: input.sql ?? "",
      dialect: input.dialect,
      order: (last?.order ?? 0) + 1,
      updatedAt: Date.now(),
    };
    await db.editorTabs.add(tab);
    if (input.activate !== false) await db.kv.put({ key: ACTIVE_TAB_KEY, value: tab.id });
    return tab;
  });
}

export async function updateTab(
  id: string,
  changes: Partial<Pick<EditorTabRecord, "title" | "sql" | "dialect">>,
): Promise<void> {
  await withStorage("save the tab", () =>
    getDb().editorTabs.update(id, { ...changes, updatedAt: Date.now() }),
  );
}

/** Close a tab and return the id of the tab that should become active (or null). */
export async function closeTab(id: string): Promise<string | null> {
  const db = getDb();
  return withStorage("close the tab", async () => {
    const tabs = await db.editorTabs.orderBy("order").toArray();
    const index = tabs.findIndex((t) => t.id === id);
    await db.editorTabs.delete(id);
    const remaining = tabs.filter((t) => t.id !== id);
    const next = remaining[Math.min(Math.max(index, 0), remaining.length - 1)]?.id ?? null;
    if (next) await db.kv.put({ key: ACTIVE_TAB_KEY, value: next });
    else await db.kv.delete(ACTIVE_TAB_KEY);
    return next;
  });
}

/** Used by other tools ("Open in Editor"): creates and activates a tab with the given SQL. */
export async function openInEditor(input: {
  title: string;
  sql: string;
  dialect: DialectId;
}): Promise<EditorTabRecord> {
  return createTab({ ...input, activate: true });
}
