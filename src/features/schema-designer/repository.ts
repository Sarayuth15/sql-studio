import { createId, getDb, withStorage } from "@/lib/db";
import {
  schemaExportSchema,
  schemaProjectSchema,
  type SchemaExport,
  type SchemaProject,
} from "@/schemas/schema-project";
import type { DialectId } from "@/types/sql";

export function newProject(name: string, dialect: DialectId): SchemaProject {
  const now = Date.now();
  return {
    id: createId(),
    name,
    dialect,
    tables: [],
    relationships: [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function listProjects(): Promise<SchemaProject[]> {
  return withStorage("load schema projects", () =>
    getDb().schemaProjects.orderBy("updatedAt").reverse().toArray(),
  );
}

export async function saveProject(project: SchemaProject): Promise<SchemaProject> {
  const parsed = schemaProjectSchema.parse({ ...project, updatedAt: Date.now() });
  await withStorage("save the schema project", () => getDb().schemaProjects.put(parsed));
  return parsed;
}

export async function deleteProject(id: string): Promise<void> {
  await withStorage("delete the schema project", () => getDb().schemaProjects.delete(id));
}

export function exportProject(project: SchemaProject): SchemaExport {
  return { format: "sql-studio-schema", version: 1, exportedAt: new Date().toISOString(), project };
}

/**
 * Validate a schema JSON file and return a project with fresh IDs so an import
 * never overwrites an existing project. References between tables, columns and
 * relationships are remapped consistently.
 */
export function parseProjectImport(data: unknown): SchemaProject {
  const parsed = schemaExportSchema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new Error(
      `This is not a valid SQL Studio schema file (${first?.path.join(".") || "root"}: ${first?.message ?? "invalid"}).`,
    );
  }
  const project = parsed.data.project;
  const ids = new Map<string, string>();
  const remap = (id: string) => {
    if (!ids.has(id)) ids.set(id, createId());
    return ids.get(id)!;
  };
  const tables = project.tables.map((t) => ({
    ...t,
    id: remap(t.id),
    columns: t.columns.map((c) => ({ ...c, id: remap(c.id) })),
    indexes: t.indexes.map((i) => ({ ...i, id: createId(), columns: i.columns.map(remap) })),
    uniques: t.uniques.map((u) => ({ ...u, id: createId(), columns: u.columns.map(remap) })),
    checks: t.checks.map((c) => ({ ...c, id: createId() })),
  }));
  const relationships = project.relationships.map((r) => ({
    ...r,
    id: createId(),
    fromTable: remap(r.fromTable),
    fromColumn: remap(r.fromColumn),
    toTable: remap(r.toTable),
    toColumn: remap(r.toColumn),
  }));
  const now = Date.now();
  return { ...project, id: createId(), tables, relationships, createdAt: now, updatedAt: now };
}
