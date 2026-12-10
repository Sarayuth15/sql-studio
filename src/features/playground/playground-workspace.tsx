"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Database,
  DatabaseBackup,
  Eraser,
  FileDown,
  History,
  Info,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FileButton } from "@/components/common/file-button";
import { ResultsView } from "@/components/common/results-view";
import { Button } from "@/components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SqlEditor } from "@/features/editor/sql-editor";
import { loadSampleIntoPlayground } from "@/features/samples/load-sample";
import { SAMPLE_PROJECTS } from "@/features/samples/sample-projects";
import { useMediaQuery } from "@/hooks/use-media-query";
import { getDb } from "@/lib/db";
import { cn, errorMessage, formatRelativeTime } from "@/lib/utils";
import { downloadBlob, readSqlFile } from "@/utils/files";
import { exportDatabaseFile, resetDatabase, useEngineState } from "./engine-store";
import { clearHistory } from "./history";
import { SAMPLE_QUERIES } from "./sample-database";
import { SchemaExplorer } from "./schema-explorer";
import { useEngineTables } from "./use-engine-tables";
import { useRunSql } from "./use-run-sql";

const INITIAL_SQL = SAMPLE_QUERIES[1].sql;

type PendingAction = { kind: "reset" } | { kind: "empty" } | { kind: "sample"; id: string } | null;

export function PlaygroundWorkspace() {
  const router = useRouter();
  const wide = useMediaQuery("(min-width: 768px)");
  const engine = useEngineState();
  const { tables, loading } = useEngineTables(true);
  const completionTables = useMemo(
    () =>
      tables.map((t) => ({
        name: t.name,
        columns: t.columns.map((c) => ({ name: c.name, type: c.type })),
      })),
    [tables],
  );
  const [sql, setSql] = useState(INITIAL_SQL);
  const runner = useRunSql("playground");
  const [pending, setPending] = useState<PendingAction>(null);
  const history =
    useLiveQuery(
      () =>
        getDb()
          .history.orderBy("executedAt")
          .reverse()
          .limit(50)
          .toArray()
          .catch(() => []),
      [],
    ) ?? [];

  const confirmPending = async () => {
    const action = pending;
    setPending(null);
    if (!action) return;
    try {
      if (action.kind === "reset") {
        await resetDatabase("sample");
        toast.success("Sample database restored");
      } else if (action.kind === "empty") {
        await resetDatabase("empty");
        toast.success("Started an empty database");
      } else {
        const sample = SAMPLE_PROJECTS.find((p) => p.id === action.id);
        if (!sample) return;
        const result = await loadSampleIntoPlayground(sample);
        if (result.error) throw new Error(result.error);
        setSql(sample.joinExamples[0].sql);
        runner.setResult(null);
        toast.success(`Loaded "${sample.title}"`);
      }
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const importFile = async (file: File) => {
    try {
      const { text, large } = await readSqlFile(file);
      setSql(text);
      toast.success(
        "SQL loaded into the editor. Review it, then press Run — imported SQL never runs automatically.",
      );
      if (large) toast.warning("Large file: running it may take a while.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const exportDb = async () => {
    try {
      const bytes = await exportDatabaseFile();
      downloadBlob(
        "sql-studio-playground.sqlite",
        new Blob([new Uint8Array(bytes)], { type: "application/vnd.sqlite3" }),
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className="flex flex-wrap items-center gap-1.5 border-b px-2 py-1.5"
        role="toolbar"
        aria-label="Playground actions"
      >
        <Button
          size="sm"
          onClick={() => runner.run(sql)}
          disabled={runner.running || engine.status === "error"}
        >
          {runner.running ? <Loader2 className="animate-spin" /> : <Play />} Run
        </Button>
        <Select value="" onValueChange={(id) => setPending({ kind: "sample", id })}>
          <SelectTrigger size="sm" className="w-56" aria-label="Load a sample project">
            <SelectValue placeholder="Load sample project…" />
          </SelectTrigger>
          <SelectContent>
            {SAMPLE_PROJECTS.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!wide && (
          <Select
            value=""
            onValueChange={(title) =>
              setSql(SAMPLE_QUERIES.find((q) => q.title === title)?.sql ?? sql)
            }
          >
            <SelectTrigger size="sm" className="w-48" aria-label="Insert a sample query">
              <SelectValue placeholder="Sample query…" />
            </SelectTrigger>
            <SelectContent>
              {SAMPLE_QUERIES.map((q) => (
                <SelectItem key={q.title} value={q.title}>
                  {q.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button size="sm" variant="outline" onClick={() => setPending({ kind: "reset" })}>
          <RotateCcw /> Reset database
        </Button>
        <Button size="sm" variant="outline" onClick={() => setPending({ kind: "empty" })}>
          <Eraser /> Empty database
        </Button>
        <FileButton accept=".sql,.txt" onFile={importFile}>
          Import .sql
        </FileButton>
        <Button size="sm" variant="outline" onClick={exportDb} disabled={engine.status !== "ready"}>
          <DatabaseBackup /> Export .sqlite
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => router.push("/editor")}
          className="ml-auto"
        >
          <FileDown /> Open SQL Editor
        </Button>
      </div>

      {engine.status === "error" && (
        <p
          role="alert"
          className="border-destructive/40 bg-destructive/5 text-destructive border-b px-3 py-1.5 text-sm"
        >
          {engine.error}
        </p>
      )}

      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        {wide && (
          <>
            <ResizablePanel id="side" defaultSize="24" minSize="16" maxSize="40">
              <Tabs defaultValue="schema" className="h-full gap-0">
                <div className="border-b p-1.5">
                  <TabsList className="h-8 w-full">
                    <TabsTrigger value="schema" className="text-xs">
                      <Database className="size-3.5" /> Schema
                    </TabsTrigger>
                    <TabsTrigger value="samples" className="text-xs">
                      Queries
                    </TabsTrigger>
                    <TabsTrigger value="history" className="text-xs">
                      <History className="size-3.5" /> History
                    </TabsTrigger>
                  </TabsList>
                </div>
                <TabsContent value="schema" className="min-h-0 overflow-auto p-1">
                  <SchemaExplorer
                    tables={tables}
                    loading={loading}
                    onInsert={(text) =>
                      setSql((s) => `${s}${s.endsWith(" ") || s.endsWith("\n") ? "" : " "}${text}`)
                    }
                  />
                </TabsContent>
                <TabsContent value="samples" className="min-h-0 overflow-auto p-2">
                  <ul className="flex flex-col gap-1">
                    {SAMPLE_QUERIES.map((q) => (
                      <li key={q.title}>
                        <button
                          type="button"
                          className="hover:bg-accent w-full rounded-md px-2 py-1.5 text-left text-sm"
                          onClick={() => setSql(q.sql)}
                        >
                          {q.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </TabsContent>
                <TabsContent value="history" className="min-h-0 overflow-auto">
                  {history.length === 0 ? (
                    <p className="text-muted-foreground p-3 text-xs">
                      Queries you run appear here.
                    </p>
                  ) : (
                    <>
                      <div className="flex justify-end p-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => clearHistory().catch((e) => toast.error(errorMessage(e)))}
                        >
                          <Trash2 className="size-3" /> Clear history
                        </Button>
                      </div>
                      <ul className="divide-y">
                        {history.map((h) => (
                          <li key={h.id}>
                            <button
                              type="button"
                              onClick={() => setSql(h.sql)}
                              className="hover:bg-accent w-full px-3 py-2 text-left"
                            >
                              <p className="line-clamp-2 font-mono text-[11px]">{h.sql}</p>
                              <p
                                className={cn(
                                  "mt-0.5 text-[10px]",
                                  h.ok ? "text-muted-foreground" : "text-destructive",
                                )}
                              >
                                {h.ok ? `${h.rowCount} rows` : "Failed"} · {h.source} ·{" "}
                                {formatRelativeTime(h.executedAt)}
                              </p>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </TabsContent>
              </Tabs>
            </ResizablePanel>
            <ResizableHandle />
          </>
        )}
        <ResizablePanel id="work" minSize="40">
          <ResizablePanelGroup orientation="vertical">
            <ResizablePanel id="pg-editor" defaultSize="45" minSize="20">
              <SqlEditor
                path="playground.sql"
                value={sql}
                onChange={setSql}
                dialect="sqlite"
                tables={completionTables}
                onRun={(s) => runner.run(s)}
                ariaLabel="Playground SQL editor"
              />
            </ResizablePanel>
            <ResizableHandle />
            <ResizablePanel id="pg-results" defaultSize="55" minSize="15">
              <ResultsView
                result={runner.result}
                running={runner.running}
                fileBase="playground-results"
                emptyHint="Press Run (or Ctrl+Enter) to execute SQL against the local sample database."
              />
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>

      <div className="bg-muted/30 text-muted-foreground flex items-start gap-2 border-t px-3 py-1.5 text-[11px]">
        <Info className="mt-0.5 size-3 shrink-0" aria-hidden />
        <p>
          Engine: SQLite 3 compiled to WebAssembly (sql.js), running entirely in this tab. It uses
          the SQLite dialect — PostgreSQL, MySQL or SQL Server–specific syntax (e.g. TOP, ILIKE,
          AUTO_INCREMENT) may fail. Data lives in memory and is reset when you reload the page. No
          real or production database is ever contacted.
        </p>
      </div>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        destructive
        title={
          pending?.kind === "reset"
            ? "Reset the sample database?"
            : pending?.kind === "empty"
              ? "Start with an empty database?"
              : "Load sample project?"
        }
        description={
          pending?.kind === "sample"
            ? "This replaces every table in the in-browser database with the sample project's tables and data."
            : "All changes you made to the in-browser database will be lost. Saved snippets and editor tabs are not affected."
        }
        confirmLabel={pending?.kind === "sample" ? "Load project" : "Reset"}
        onConfirm={confirmPending}
      />
      {runner.confirmDialog}
    </div>
  );
}
