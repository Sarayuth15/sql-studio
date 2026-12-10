"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, Eraser, Loader2, PanelLeft, Play, Save, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/common/copy-button";
import { DialectSelect } from "@/components/common/dialect-select";
import { FileButton } from "@/components/common/file-button";
import { ResultsView } from "@/components/common/results-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getDialect } from "@/config/dialects";
import { SchemaExplorer } from "@/features/playground/schema-explorer";
import { useEngineTables } from "@/features/playground/use-engine-tables";
import { useRunSql } from "@/features/playground/use-run-sql";
import { listFolders } from "@/features/snippets/repository";
import { SnippetFormDialog } from "@/features/snippets/snippet-form-dialog";
import { usePreferences } from "@/hooks/use-preferences";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useSqlValidation } from "@/hooks/use-sql-validation";
import { formatSql } from "@/lib/sql/formatter";
import { splitStatements } from "@/lib/sql/lexer";
import { errorMessage } from "@/lib/utils";
import { safeFileName } from "@/utils/export";
import { downloadText, readSqlFile } from "@/utils/files";
import { ProblemsList } from "./problems-list";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { SqlEditor } from "./sql-editor";
import { TabStrip } from "./tab-strip";
import { useEditorTabs } from "./use-editor-tabs";

export function EditorWorkspace() {
  const [prefs] = usePreferences();
  const editor = useEditorTabs(prefs.defaultDialect);
  const tab = editor.activeTab;
  const { tables, loading: tablesLoading } = useEngineTables(true);
  const completionTables = useMemo(
    () =>
      tables.map((t) => ({
        name: t.name,
        columns: t.columns.map((c) => ({ name: c.name, type: c.type })),
      })),
    [tables],
  );
  const runner = useRunSql("editor");
  const validation = useSqlValidation(tab?.sql ?? "", tab?.dialect ?? "postgresql", !!tab);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [schemaToggle, setShowSchema] = useState(true);
  const wide = useMediaQuery("(min-width: 1024px)");
  const showSchema = schemaToggle && wide;
  const [saveOpen, setSaveOpen] = useState(false);
  const [bottomTab, setBottomTab] = useState("results");
  const folders = useLiveQuery(() => listFolders().catch(() => []), []) ?? [];

  const statementCount = useMemo(() => (tab ? splitStatements(tab.sql).length : 0), [tab]);
  const problemCount = validation.diagnostics.length;

  if (editor.loading || !tab) {
    return (
      <div
        className="text-muted-foreground flex h-full items-center justify-center gap-2 text-sm"
        role="status"
      >
        <Loader2 className="size-4 animate-spin" /> Loading workspace…
      </div>
    );
  }

  const format = () => {
    try {
      editor.setSql(
        tab.id,
        formatSql(tab.sql, {
          dialect: tab.dialect,
          keywordCase: prefs.keywordCase,
          tabWidth: prefs.editorTabSize,
        }),
      );
      toast.success("SQL formatted");
    } catch (error) {
      toast.error(`Could not format: ${errorMessage(error)}`);
    }
  };

  const run = (sql: string) => {
    setBottomTab("results");
    runner.run(sql);
  };

  const importFile = async (file: File) => {
    try {
      const { text, large, name } = await readSqlFile(file);
      editor.addTab({
        title: name.replace(/\.(sql|txt)$/i, "").slice(0, 60),
        sql: text,
        dialect: tab.dialect,
      });
      toast.success(`Imported ${name}. Imported SQL is never run automatically.`);
      if (large) toast.warning("This is a large file; editing and validation may be slower.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const insertText = (text: string) =>
    editor.setSql(
      tab.id,
      tab.sql + (tab.sql.endsWith(" ") || tab.sql.endsWith("\n") || !tab.sql ? "" : " ") + text,
    );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <TabStrip
        tabs={editor.tabs}
        activeId={tab.id}
        onSelect={editor.setActive}
        onClose={editor.closeTab}
        onRename={(id, title) => editor.updateMeta(id, { title })}
        onAdd={() => editor.addTab()}
      />

      <div
        className="flex flex-wrap items-center gap-1.5 border-b px-2 py-1.5"
        role="toolbar"
        aria-label="Editor actions"
      >
        <Button size="sm" onClick={() => run(tab.sql)} disabled={runner.running}>
          {runner.running ? <Loader2 className="animate-spin" /> : <Play />}
          Run
        </Button>
        <DialectSelect
          value={tab.dialect}
          onChange={(dialect) => editor.updateMeta(tab.id, { dialect })}
        />
        <Button size="sm" variant="outline" onClick={format}>
          <Wand2 /> Format
        </Button>
        <Button size="sm" variant="outline" onClick={() => setSaveOpen(true)}>
          <Save /> Save snippet
        </Button>
        <FileButton accept=".sql,.txt" onFile={importFile}>
          Import
        </FileButton>
        <Button
          size="sm"
          variant="outline"
          onClick={() => downloadText(safeFileName(tab.title, "sql"), tab.sql, "application/sql")}
          disabled={!tab.sql}
        >
          <Download /> Download
        </Button>
        <CopyButton text={tab.sql} label="Copy SQL" />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => editor.setSql(tab.id, "")}
          disabled={!tab.sql}
        >
          <Eraser /> Clear
        </Button>
        <div className="ml-auto flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowSchema((s) => !s)}
            aria-pressed={schemaToggle}
            className="hidden lg:inline-flex"
          >
            <PanelLeft /> Schema
          </Button>
          <ShortcutsDialog />
        </div>
      </div>

      {editor.memory && (
        <p role="status" className="border-warning/50 bg-warning/10 border-b px-3 py-1 text-xs">
          Tabs cannot be saved because browser storage is unavailable ({editor.storageError}). They
          will be lost when you close the page.
        </p>
      )}

      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        {showSchema && (
          <>
            <ResizablePanel id="schema" defaultSize="18" minSize="12" maxSize="35">
              <div className="flex h-full flex-col">
                <p className="text-muted-foreground border-b px-3 py-2 text-xs font-semibold uppercase">
                  Sample database
                </p>
                <div className="min-h-0 flex-1 overflow-auto p-1">
                  <SchemaExplorer tables={tables} loading={tablesLoading} onInsert={insertText} />
                </div>
              </div>
            </ResizablePanel>
            <ResizableHandle />
          </>
        )}
        <ResizablePanel id="main" minSize="40">
          <ResizablePanelGroup orientation="vertical">
            <ResizablePanel id="editor" defaultSize="60" minSize="20">
              <SqlEditor
                path={`tab-${tab.id}.sql`}
                value={tab.sql}
                dialect={tab.dialect}
                onChange={(sql) => editor.setSql(tab.id, sql)}
                diagnostics={validation.diagnostics}
                tables={completionTables}
                onRun={run}
                onFormat={format}
                onSave={() => setSaveOpen(true)}
                onCursorChange={setCursor}
                ariaLabel={`SQL editor: ${tab.title}`}
              />
            </ResizablePanel>
            <ResizableHandle />
            <ResizablePanel id="results" defaultSize="40" minSize="15">
              <Tabs value={bottomTab} onValueChange={setBottomTab} className="h-full gap-0">
                <div className="flex items-center gap-2 border-b px-2 py-1">
                  <TabsList className="h-8">
                    <TabsTrigger value="results" className="text-xs">
                      Results
                    </TabsTrigger>
                    <TabsTrigger value="problems" className="text-xs">
                      Problems {problemCount > 0 && <Badge variant="warning">{problemCount}</Badge>}
                    </TabsTrigger>
                  </TabsList>
                  {tab.dialect !== "sqlite" && (
                    <p className="text-muted-foreground truncate text-[11px]">
                      Runs on the in-browser SQLite sample database; {getDialect(tab.dialect).label}
                      -specific syntax may not run.
                    </p>
                  )}
                </div>
                <TabsContent value="results" className="min-h-0">
                  <ResultsView
                    result={runner.result}
                    running={runner.running}
                    fileBase={tab.title}
                  />
                </TabsContent>
                <TabsContent value="problems" className="min-h-0 overflow-auto">
                  <ProblemsList diagnostics={validation.diagnostics} checked={validation.checked} />
                </TabsContent>
              </Tabs>
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>

      <div
        className="text-muted-foreground flex h-6 shrink-0 items-center gap-4 border-t px-3 text-[11px]"
        aria-label="Editor status"
      >
        <span>
          Ln {cursor.line}, Col {cursor.column}
        </span>
        <span>{tab.sql.split("\n").length} lines</span>
        <span>
          {statementCount} statement{statementCount === 1 ? "" : "s"}
        </span>
        <span>
          {validation.checked
            ? problemCount
              ? `${problemCount} problem${problemCount === 1 ? "" : "s"}`
              : "No problems"
            : "Checking…"}
        </span>
        <span className="ml-auto">{getDialect(tab.dialect).label}</span>
      </div>

      <SnippetFormDialog
        open={saveOpen}
        onOpenChange={setSaveOpen}
        folders={folders}
        initial={{ sql: tab.sql, dialect: tab.dialect, title: tab.title }}
      />
      {runner.confirmDialog}
    </div>
  );
}
