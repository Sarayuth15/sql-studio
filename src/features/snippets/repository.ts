import { createId, getDb, withStorage, type FolderRecord, type SnippetRecord } from "@/lib/db";
import {
  folderNameSchema,
  snippetExportSchema,
  snippetFormSchema,
  type SnippetExport,
} from "@/schemas/snippets";
import type { z } from "zod";

type SnippetInput = z.input<typeof snippetFormSchema>;

export async function createSnippet(input: SnippetInput): Promise<SnippetRecord> {
  const values = snippetFormSchema.parse(input);
  const now = Date.now();
  const record: SnippetRecord = {
    id: createId(),
    ...values,
    tags: normalizeTags(values.tags),
    createdAt: now,
    updatedAt: now,
  };
  await withStorage("save the snippet", () => getDb().snippets.add(record));
  return record;
}

export async function updateSnippet(
  id: string,
  input: Partial<SnippetInput>,
): Promise<SnippetRecord> {
  const db = getDb();
  const existing = await withStorage("load the snippet", () => db.snippets.get(id));
  if (!existing) throw new Error("Snippet not found.");
  const merged = snippetFormSchema.parse({ ...existing, ...input });
  const record: SnippetRecord = {
    ...existing,
    ...merged,
    tags: normalizeTags(merged.tags),
    updatedAt: Date.now(),
  };
  await withStorage("update the snippet", () => db.snippets.put(record));
  return record;
}

export async function deleteSnippet(id: string): Promise<void> {
  await withStorage("delete the snippet", () => getDb().snippets.delete(id));
}

export async function toggleFavorite(id: string): Promise<void> {
  const db = getDb();
  await withStorage("update the snippet", async () => {
    const existing = await db.snippets.get(id);
    if (existing)
      await db.snippets.update(id, { favorite: !existing.favorite, updatedAt: Date.now() });
  });
}

export async function listSnippets(): Promise<SnippetRecord[]> {
  return withStorage("load snippets", () =>
    getDb().snippets.orderBy("updatedAt").reverse().toArray(),
  );
}

export interface SnippetFilter {
  query?: string;
  folderId?: string | null | "all";
  tag?: string | null;
  favoritesOnly?: boolean;
}

/** Filter snippets in memory (titles, descriptions, SQL text and tags). */
export function filterSnippets(snippets: SnippetRecord[], filter: SnippetFilter): SnippetRecord[] {
  const query = filter.query?.trim().toLowerCase() ?? "";
  return snippets.filter((s) => {
    if (filter.favoritesOnly && !s.favorite) return false;
    if (
      filter.folderId !== undefined &&
      filter.folderId !== "all" &&
      s.folderId !== filter.folderId
    )
      return false;
    if (filter.tag && !s.tags.includes(filter.tag)) return false;
    if (!query) return true;
    return (
      s.title.toLowerCase().includes(query) ||
      s.description.toLowerCase().includes(query) ||
      s.sql.toLowerCase().includes(query) ||
      s.tags.some((t) => t.toLowerCase().includes(query))
    );
  });
}

export function normalizeTags(tags: string[]): string[] {
  return Array.from(new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))).sort();
}

export function parseTagInput(input: string): string[] {
  return normalizeTags(input.split(","));
}

/* ------------------------------------ Folders ----------------------------------- */

export async function createFolder(name: string): Promise<FolderRecord> {
  const folder: FolderRecord = {
    id: createId(),
    name: folderNameSchema.parse(name),
    createdAt: Date.now(),
  };
  await withStorage("create the folder", () => getDb().folders.add(folder));
  return folder;
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const parsed = folderNameSchema.parse(name);
  await withStorage("rename the folder", () => getDb().folders.update(id, { name: parsed }));
}

/** Delete a folder; its snippets move to "Unfiled" rather than being deleted. */
export async function deleteFolder(id: string): Promise<void> {
  const db = getDb();
  await withStorage("delete the folder", () =>
    db.transaction("rw", db.folders, db.snippets, async () => {
      await db.snippets.where("folderId").equals(id).modify({ folderId: null });
      await db.folders.delete(id);
    }),
  );
}

export async function listFolders(): Promise<FolderRecord[]> {
  return withStorage("load folders", () => getDb().folders.orderBy("name").toArray());
}

/* -------------------------------- Import / export -------------------------------- */

export async function exportSnippets(ids?: string[]): Promise<SnippetExport> {
  const db = getDb();
  const [snippets, folders] = await withStorage("read snippets", () =>
    Promise.all([db.snippets.toArray(), db.folders.toArray()]),
  );
  const selected = ids ? snippets.filter((s) => ids.includes(s.id)) : snippets;
  const usedFolders = new Set(selected.map((s) => s.folderId).filter(Boolean));
  return {
    format: "sql-studio-snippets",
    version: 1,
    exportedAt: new Date().toISOString(),
    folders: folders.filter((f) => usedFolders.has(f.id)),
    snippets: selected,
  };
}

export interface ImportSummary {
  imported: number;
  foldersCreated: number;
}

/**
 * Import snippets from parsed JSON. The data is validated with zod first.
 * Imported snippets always get new IDs (nothing is overwritten); folders are
 * matched by name so repeated imports do not duplicate them.
 */
export async function importSnippets(data: unknown): Promise<ImportSummary> {
  const parsed = snippetExportSchema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new Error(
      `This is not a valid SQL Studio snippet file (${first?.path.join(".") || "root"}: ${first?.message ?? "invalid"}).`,
    );
  }
  const db = getDb();
  return withStorage("import snippets", () =>
    db.transaction("rw", db.folders, db.snippets, async () => {
      const existingFolders = await db.folders.toArray();
      const folderMap = new Map<string, string>();
      let foldersCreated = 0;
      for (const folder of parsed.data.folders) {
        const match = existingFolders.find(
          (f) => f.name.toLowerCase() === folder.name.toLowerCase(),
        );
        if (match) folderMap.set(folder.id, match.id);
        else {
          const created: FolderRecord = {
            id: createId(),
            name: folder.name,
            createdAt: Date.now(),
          };
          await db.folders.add(created);
          existingFolders.push(created);
          folderMap.set(folder.id, created.id);
          foldersCreated += 1;
        }
      }
      const now = Date.now();
      const records: SnippetRecord[] = parsed.data.snippets.map((s) => ({
        ...s,
        id: createId(),
        folderId: s.folderId ? (folderMap.get(s.folderId) ?? null) : null,
        tags: normalizeTags(s.tags),
        updatedAt: now,
      }));
      await db.snippets.bulkAdd(records);
      return { imported: records.length, foldersCreated };
    }),
  );
}
