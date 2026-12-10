import { z } from "zod";
import { createId, getDb, withStorage } from "@/lib/db";
import { dialectSchema } from "@/schemas/common";
import { schemaProjectSchema } from "@/schemas/schema-project";
import { snippetExportSchema } from "@/schemas/snippets";

/** Full local backup: snippets, folders, schema projects and editor tabs (no history, no credentials). */
export const backupSchema = z.object({
  format: z.literal("sql-studio-backup"),
  version: z.literal(1),
  exportedAt: z.string(),
  snippets: snippetExportSchema.shape.snippets,
  folders: snippetExportSchema.shape.folders,
  schemaProjects: z.array(schemaProjectSchema).max(1000),
  editorTabs: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        title: z.string().max(120),
        sql: z.string().max(10_000_000),
        dialect: dialectSchema,
        order: z.number(),
        updatedAt: z.number(),
      }),
    )
    .max(100),
});

export type Backup = z.infer<typeof backupSchema>;

export async function createBackup(): Promise<Backup> {
  const db = getDb();
  const [snippets, folders, schemaProjects, editorTabs] = await withStorage("read local data", () =>
    Promise.all([
      db.snippets.toArray(),
      db.folders.toArray(),
      db.schemaProjects.toArray(),
      db.editorTabs.toArray(),
    ]),
  );
  return {
    format: "sql-studio-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    snippets,
    folders,
    schemaProjects,
    editorTabs,
  };
}

/**
 * Restore a backup by adding its records alongside existing data. Records whose
 * id already exists get a new id, so nothing local is overwritten.
 */
export async function restoreBackup(
  data: unknown,
): Promise<{ snippets: number; projects: number; tabs: number }> {
  const parsed = backupSchema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new Error(
      `This is not a valid SQL Studio backup (${first?.path.join(".") || "root"}: ${first?.message ?? "invalid"}).`,
    );
  }
  const backup = parsed.data;
  const db = getDb();
  return withStorage("restore the backup", () =>
    db.transaction("rw", [db.snippets, db.folders, db.schemaProjects, db.editorTabs], async () => {
      const folderIds = new Map<string, string>();
      for (const folder of backup.folders) {
        const exists = await db.folders.get(folder.id);
        const id = exists ? createId() : folder.id;
        folderIds.set(folder.id, id);
        await db.folders.add({ ...folder, id });
      }
      for (const snippet of backup.snippets) {
        const exists = await db.snippets.get(snippet.id);
        await db.snippets.add({
          ...snippet,
          id: exists ? createId() : snippet.id,
          folderId: snippet.folderId ? (folderIds.get(snippet.folderId) ?? null) : null,
        });
      }
      for (const project of backup.schemaProjects) {
        const exists = await db.schemaProjects.get(project.id);
        await db.schemaProjects.add({ ...project, id: exists ? createId() : project.id });
      }
      const tabCount = await db.editorTabs.count();
      const room = Math.max(0, 30 - tabCount);
      const tabs = backup.editorTabs.slice(0, room);
      for (const tab of tabs) {
        const exists = await db.editorTabs.get(tab.id);
        await db.editorTabs.add({ ...tab, id: exists ? createId() : tab.id });
      }
      return {
        snippets: backup.snippets.length,
        projects: backup.schemaProjects.length,
        tabs: tabs.length,
      };
    }),
  );
}
