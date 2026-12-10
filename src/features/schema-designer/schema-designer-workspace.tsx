"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  CheckCircle2,
  Code2,
  Download,
  FileJson,
  FolderOpen,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { CopyButton } from "@/components/common/copy-button";
import { DialectSelect } from "@/components/common/dialect-select";
import { EmptyState } from "@/components/common/empty-state";
import { FileButton } from "@/components/common/file-button";
import { MessageList } from "@/components/common/messages";
import { SqlCodeBlock } from "@/components/common/sql-code-block";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { openInEditor } from "@/features/editor/tabs-repository";
import { SAMPLE_PROJECTS } from "@/features/samples/sample-projects";
import { usePreferences } from "@/hooks/use-preferences";
import { createId } from "@/lib/db";
import { cn, errorMessage, formatRelativeTime } from "@/lib/utils";
import {
  schemaProjectSchema,
  type ReferentialAction,
  type SchemaProject,
  type SchemaRelationship,
} from "@/schemas/schema-project";
import { safeFileName } from "@/utils/export";
import { downloadText, readJsonFile } from "@/utils/files";
import { generateDdl } from "./ddl";
import {
  deleteProject,
  exportProject,
  listProjects,
  newProject,
  parseProjectImport,
  saveProject,
} from "./repository";
import { SchemaDiagram } from "./schema-diagram";
import { newColumn, TableEditor } from "./table-editor";

const ACTIONS: ReferentialAction[] = [
  "NO ACTION",
  "RESTRICT",
  "CASCADE",
  "SET NULL",
  "SET DEFAULT",
];

export function SchemaDesignerWorkspace() {
  const router = useRouter();
  const [prefs] = usePreferences();
  const projects = useLiveQuery(() => listProjects().catch(() => null), []);
  const [project, setProject] = useState<SchemaProject | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "invalid" | "error">("saved");
  const [ddlOptions, setDdlOptions] = useState({
    includeDropStatements: false,
    ifNotExists: false,
  });
  const [toDelete, setToDelete] = useState<SchemaProject | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Autosave valid projects shortly after each change.
  const update = (next: SchemaProject) => {
    setProject(next);
    if (timer.current) clearTimeout(timer.current);
    const valid = schemaProjectSchema.safeParse(next);
    if (!valid.success) {
      setSaveState("invalid");
      return;
    }
    setSaveState("saving");
    timer.current = setTimeout(() => {
      saveProject(next)
        .then(() => setSaveState("saved"))
        .catch((e) => {
          setSaveState("error");
          toast.error(errorMessage(e));
        });
    }, 500);
  };

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const parseIssues = useMemo(() => {
    if (!project) return [];
    const result = schemaProjectSchema.safeParse(project);
    return result.success ? [] : Array.from(new Set(result.error.issues.map((i) => i.message)));
  }, [project]);
  const ddl = useMemo(
    () => (project ? generateDdl(project, { dialect: project.dialect, ...ddlOptions }) : null),
    [project, ddlOptions],
  );

  const createProject = async (base?: SchemaProject) => {
    const fresh = base ?? newProject("Untitled schema", prefs.defaultDialect);
    try {
      const saved = await saveProject(fresh);
      setProject(saved);
      setSaveState("saved");
    } catch (error) {
      // Storage unavailable: still allow editing in memory.
      setProject(fresh);
      setSaveState("error");
      toast.error(errorMessage(error));
    }
  };

  const openSample = (id: string) => {
    const sample = SAMPLE_PROJECTS.find((s) => s.id === id);
    if (!sample) return;
    const copy = parseProjectImport(
      JSON.parse(JSON.stringify(exportProject({ ...sample.project, name: sample.title }))),
    );
    void createProject(copy);
  };

  const importJson = async (file: File) => {
    try {
      const data = await readJsonFile(file);
      const imported = parseProjectImport(data);
      await createProject(imported);
      toast.success(`Imported "${imported.name}"`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const updateRelationship = (id: string, changes: Partial<SchemaRelationship>) =>
    project &&
    update({
      ...project,
      relationships: project.relationships.map((r) => (r.id === id ? { ...r, ...changes } : r)),
    });

  return (
    <div className="flex flex-col gap-4 p-4 md:flex-row md:p-6">
      <aside className="flex shrink-0 flex-col gap-3 md:w-60" aria-label="Schema projects">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => createProject()}>
            <Plus /> New project
          </Button>
          <FileButton accept=".json" onFile={importJson}>
            Import JSON
          </FileButton>
        </div>
        <Select value="" onValueChange={openSample}>
          <SelectTrigger size="sm" className="w-full" aria-label="Open a sample project">
            <SelectValue placeholder="Open a sample project…" />
          </SelectTrigger>
          <SelectContent>
            {SAMPLE_PROJECTS.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="rounded-lg border">
          <p className="text-muted-foreground border-b px-3 py-2 text-xs font-semibold uppercase">
            Saved projects
          </p>
          {projects === undefined ? (
            <p className="text-muted-foreground p-3 text-xs">Loading…</p>
          ) : projects === null ? (
            <p className="text-destructive p-3 text-xs">
              Browser storage is unavailable; projects cannot be saved.
            </p>
          ) : projects.length === 0 ? (
            <p className="text-muted-foreground p-3 text-xs">No saved projects yet.</p>
          ) : (
            <ul className="max-h-80 divide-y overflow-auto">
              {projects.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    "flex items-center gap-1 px-2 py-1.5 text-sm",
                    project?.id === p.id && "bg-accent",
                  )}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => setProject(p)}
                  >
                    <span className="block truncate">{p.name}</span>
                    <span className="text-muted-foreground block text-[10px]">
                      {p.tables.length} tables · {formatRelativeTime(p.updatedAt)}
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete project ${p.name}`}
                    onClick={() => setToDelete(p)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col gap-4">
        {!project ? (
          <EmptyState
            icon={FolderOpen}
            title="No project open"
            description="Create a new schema project, open a saved one, import a JSON file, or start from a sample. No database connection is needed."
            action={
              <Button onClick={() => createProject()}>
                <Plus /> New project
              </Button>
            }
          />
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="sd-name">Project name</Label>
                <Input
                  id="sd-name"
                  className="w-64"
                  value={project.name}
                  onChange={(e) => update({ ...project, name: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="sd-dialect">Target dialect</Label>
                <DialectSelect
                  id="sd-dialect"
                  value={project.dialect}
                  onChange={(dialect) => update({ ...project, dialect })}
                />
              </div>
              <span
                className="text-muted-foreground flex items-center gap-1.5 pb-2 text-xs"
                role="status"
              >
                {saveState === "saving" && (
                  <>
                    <Loader2 className="size-3 animate-spin" /> Saving…
                  </>
                )}
                {saveState === "saved" && (
                  <>
                    <CheckCircle2 className="text-success size-3" /> Saved locally
                  </>
                )}
                {saveState === "invalid" && (
                  <span className="text-destructive">Not saved — fix the highlighted names</span>
                )}
                {saveState === "error" && (
                  <span className="text-destructive">Not saved — storage error</span>
                )}
              </span>
            </div>
            {parseIssues.length > 0 && <MessageList errors={parseIssues} />}

            <Tabs defaultValue="tables">
              <TabsList>
                <TabsTrigger value="tables">Tables ({project.tables.length})</TabsTrigger>
                <TabsTrigger value="relationships">
                  Relationships ({project.relationships.length})
                </TabsTrigger>
                <TabsTrigger value="diagram">Diagram</TabsTrigger>
                <TabsTrigger value="ddl">SQL &amp; export</TabsTrigger>
              </TabsList>

              <TabsContent value="tables" className="mt-2 flex flex-col gap-3">
                {project.tables.map((table) => (
                  <TableEditor
                    key={table.id}
                    table={table}
                    dialect={project.dialect}
                    onChange={(t) =>
                      update({
                        ...project,
                        tables: project.tables.map((x) => (x.id === t.id ? t : x)),
                      })
                    }
                    onDelete={() =>
                      update({
                        ...project,
                        tables: project.tables.filter((x) => x.id !== table.id),
                        relationships: project.relationships.filter(
                          (r) => r.fromTable !== table.id && r.toTable !== table.id,
                        ),
                      })
                    }
                  />
                ))}
                <Button
                  variant="outline"
                  className="w-fit"
                  onClick={() => {
                    const id = newColumn("id", "INTEGER");
                    id.primaryKey = true;
                    id.nullable = false;
                    const n = project.tables.length;
                    update({
                      ...project,
                      tables: [
                        ...project.tables,
                        {
                          id: createId(),
                          name: `table_${n + 1}`,
                          columns: [id],
                          indexes: [],
                          checks: [],
                          uniques: [],
                          position: { x: (n % 3) * 280, y: Math.floor(n / 3) * 240 },
                        },
                      ],
                    });
                  }}
                >
                  <Plus /> Add table
                </Button>
              </TabsContent>

              <TabsContent value="relationships" className="mt-2 flex flex-col gap-3">
                {project.relationships.length === 0 && (
                  <p className="text-muted-foreground text-sm">
                    No relationships yet. A relationship becomes a FOREIGN KEY constraint.
                  </p>
                )}
                {project.relationships.map((rel) => {
                  const fromTable = project.tables.find((t) => t.id === rel.fromTable);
                  const toTable = project.tables.find((t) => t.id === rel.toTable);
                  return (
                    <div
                      key={rel.id}
                      className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-xs"
                    >
                      <Input
                        aria-label="Constraint name"
                        className="h-8 w-52 font-mono text-xs"
                        value={rel.name}
                        onChange={(e) => updateRelationship(rel.id, { name: e.target.value })}
                      />
                      {(
                        [
                          ["fromTable", "fromColumn", fromTable, "From"],
                          ["toTable", "toColumn", toTable, "References"],
                        ] as const
                      ).map(([tKey, cKey, table, label]) => (
                        <span key={tKey} className="flex items-center gap-1">
                          <span className="text-muted-foreground">{label}</span>
                          <Select
                            value={rel[tKey]}
                            onValueChange={(v) =>
                              updateRelationship(rel.id, {
                                [tKey]: v,
                                [cKey]:
                                  project.tables.find((t) => t.id === v)?.columns[0]?.id ?? "",
                              })
                            }
                          >
                            <SelectTrigger
                              size="sm"
                              className="w-36 text-xs"
                              aria-label={`${label} table`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {project.tables.map((t) => (
                                <SelectItem key={t.id} value={t.id}>
                                  {t.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Select
                            value={rel[cKey] || undefined}
                            onValueChange={(v) => updateRelationship(rel.id, { [cKey]: v })}
                          >
                            <SelectTrigger
                              size="sm"
                              className="w-36 text-xs"
                              aria-label={`${label} column`}
                            >
                              <SelectValue placeholder="column" />
                            </SelectTrigger>
                            <SelectContent>
                              {(table?.columns ?? []).map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  {c.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </span>
                      ))}
                      {(["onDelete", "onUpdate"] as const).map((key) => (
                        <Select
                          key={key}
                          value={rel[key]}
                          onValueChange={(v) =>
                            updateRelationship(rel.id, { [key]: v as ReferentialAction })
                          }
                        >
                          <SelectTrigger
                            size="sm"
                            className="w-40 text-xs"
                            aria-label={key === "onDelete" ? "On delete" : "On update"}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ACTIONS.map((a) => (
                              <SelectItem key={a} value={a}>
                                {key === "onDelete" ? "ON DELETE" : "ON UPDATE"} {a}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ))}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove relationship ${rel.name}`}
                        onClick={() =>
                          update({
                            ...project,
                            relationships: project.relationships.filter((r) => r.id !== rel.id),
                          })
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  );
                })}
                <Button
                  variant="outline"
                  className="w-fit"
                  disabled={project.tables.length === 0}
                  onClick={() => {
                    const from = project.tables[project.tables.length - 1];
                    const to = project.tables[0];
                    update({
                      ...project,
                      relationships: [
                        ...project.relationships,
                        {
                          id: createId(),
                          name: `fk_${from.name}_${to.name}`,
                          fromTable: from.id,
                          fromColumn: from.columns[from.columns.length - 1]?.id ?? "",
                          toTable: to.id,
                          toColumn:
                            to.columns.find((c) => c.primaryKey)?.id ?? to.columns[0]?.id ?? "",
                          onDelete: "NO ACTION",
                          onUpdate: "NO ACTION",
                        },
                      ],
                    });
                  }}
                >
                  <Plus /> Add relationship
                </Button>
              </TabsContent>

              <TabsContent value="diagram" className="mt-2">
                <SchemaDiagram
                  project={project}
                  onMove={(tableId, position) =>
                    update({
                      ...project,
                      tables: project.tables.map((t) =>
                        t.id === tableId ? { ...t, position } : t,
                      ),
                    })
                  }
                />
                <p className="text-muted-foreground mt-2 text-xs">
                  Drag a table by its header to rearrange the diagram. Lines point to the referenced
                  column.
                </p>
              </TabsContent>

              <TabsContent value="ddl" className="mt-2 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <Label className="font-normal">
                    <Checkbox
                      checked={ddlOptions.includeDropStatements}
                      onCheckedChange={(v) =>
                        setDdlOptions((o) => ({ ...o, includeDropStatements: v === true }))
                      }
                    />
                    Include DROP TABLE statements
                  </Label>
                  <Label className="font-normal">
                    <Checkbox
                      checked={ddlOptions.ifNotExists}
                      onCheckedChange={(v) =>
                        setDdlOptions((o) => ({ ...o, ifNotExists: v === true }))
                      }
                    />
                    IF NOT EXISTS
                  </Label>
                </div>
                <MessageList errors={ddl?.errors ?? []} warnings={ddl?.warnings ?? []} />
                {ddl?.sql && (
                  <SqlCodeBlock sql={ddl.sql} label="Generated DDL" className="max-h-[480px]" />
                )}
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={ddl?.sql ?? ""} label="Copy SQL" />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!ddl?.sql}
                    onClick={() =>
                      downloadText(
                        safeFileName(`${project.name}-${project.dialect}`, "sql"),
                        ddl?.sql ?? "",
                        "application/sql",
                      )
                    }
                  >
                    <Download /> Export SQL
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadText(
                        safeFileName(project.name, "schema.json"),
                        JSON.stringify(exportProject(project), null, 2),
                        "application/json",
                      )
                    }
                  >
                    <FileJson /> Export JSON
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!ddl?.sql}
                    onClick={async () => {
                      try {
                        await openInEditor({
                          title: `${project.name} DDL`,
                          sql: ddl?.sql ?? "",
                          dialect: project.dialect,
                        });
                        router.push("/editor");
                      } catch (error) {
                        toast.error(errorMessage(error));
                      }
                    }}
                  >
                    <Code2 /> Open in Editor
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </>
        )}
      </section>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete "${toDelete?.name}"?`}
        description="The schema project is removed from this browser. Export it as JSON first if you want a copy."
        destructive
        confirmLabel="Delete project"
        onConfirm={async () => {
          const target = toDelete;
          setToDelete(null);
          if (!target) return;
          try {
            await deleteProject(target.id);
            if (project?.id === target.id) setProject(null);
            toast.success("Project deleted");
          } catch (error) {
            toast.error(errorMessage(error));
          }
        }}
      />
    </div>
  );
}
