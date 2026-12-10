"use client";

import { useEffect, useRef } from "react";
import Editor, { type Monaco, type OnMount } from "@monaco-editor/react";
import { getDialect } from "@/config/dialects";
import { usePreferences } from "@/hooks/use-preferences";
import { useResolvedTheme } from "@/hooks/use-theme";
import type { Diagnostic, DialectId } from "@/types/sql";
import {
  clearModelCompletionContext,
  registerSqlCompletion,
  setModelCompletionContext,
  type CompletionTable,
} from "./monaco-setup";

type EditorInstance = Parameters<OnMount>[0];

export interface SqlEditorProps {
  value: string;
  onChange?: (value: string) => void;
  dialect: DialectId;
  readOnly?: boolean;
  ariaLabel?: string;
  diagnostics?: Diagnostic[];
  tables?: CompletionTable[];
  onRun?: (selectedOrAll: string) => void;
  onSave?: () => void;
  onFormat?: () => void;
  onCursorChange?: (position: { line: number; column: number }) => void;
  /** Path makes Monaco keep a separate model (undo history) per tab. */
  path?: string;
  minimal?: boolean;
}

export default function SqlEditorImpl({
  value,
  onChange,
  dialect,
  readOnly,
  ariaLabel = "SQL editor",
  diagnostics = [],
  tables = [],
  onRun,
  onSave,
  onFormat,
  onCursorChange,
  path,
  minimal,
}: SqlEditorProps) {
  const [prefs] = usePreferences();
  const appTheme = useResolvedTheme();
  const theme = prefs.editorTheme === "auto" ? appTheme : prefs.editorTheme;
  const editorRef = useRef<EditorInstance | null>(null);
  const monacoRef = useRef<Monaco | null>(null);
  // Keep latest callbacks without re-registering Monaco actions.
  const callbacks = useRef({ onRun, onSave, onFormat, onCursorChange });
  useEffect(() => {
    callbacks.current = { onRun, onSave, onFormat, onCursorChange };
  });

  // Values this editor emitted through onChange. A parent re-render can briefly pass
  // back an older one of these while the user keeps typing; those must not overwrite
  // the editor. Any other value is an external change (format, clear, tab switch).
  const emitted = useRef<string[]>([]);
  const lastPath = useRef(path);

  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    if (lastPath.current !== path) {
      lastPath.current = path;
      emitted.current = [];
    }
    // Monaco picks CRLF on Windows user agents; keep SQL consistently LF so saved
    // snippets, downloads and formatting are identical on every platform.
    if (model.getEOL() !== "\n" && monacoRef.current)
      model.setEOL(monacoRef.current.editor.EndOfLineSequence.LF);
    if (value === model.getValue() || emitted.current.includes(value)) return;
    emitted.current = [];
    editor.pushUndoStop();
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text: value }], () => null);
    editor.pushUndoStop();
  }, [value, path]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    registerSqlCompletion(monaco);
    editor.getModel()?.setEOL(monaco.editor.EndOfLineSequence.LF);
    const uri = editor.getModel()?.uri.toString();
    if (uri) setModelCompletionContext(uri, dialect, tables);

    editor.addAction({
      id: "sql-studio.run",
      label: "Run SQL",
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
      contextMenuGroupId: "navigation",
      contextMenuOrder: 1,
      run: (ed) => {
        const selection = ed.getSelection();
        const model = ed.getModel();
        const selected =
          selection && model && !selection.isEmpty() ? model.getValueInRange(selection) : "";
        callbacks.current.onRun?.(selected.trim() ? selected : (model?.getValue() ?? ""));
      },
    });
    editor.addAction({
      id: "sql-studio.format",
      label: "Format SQL",
      keybindings: [monaco.KeyMod.Shift | monaco.KeyMod.Alt | monaco.KeyCode.KeyF],
      contextMenuGroupId: "1_modification",
      run: () => callbacks.current.onFormat?.(),
    });
    editor.addAction({
      id: "sql-studio.save",
      label: "Save as Snippet",
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
      run: () => callbacks.current.onSave?.(),
    });
    editor.onDidChangeCursorPosition((e) =>
      callbacks.current.onCursorChange?.({
        line: e.position.lineNumber,
        column: e.position.column,
      }),
    );
  };

  // Keep completion context in sync with the dialect / known tables.
  useEffect(() => {
    const uri = editorRef.current?.getModel()?.uri.toString();
    if (uri) setModelCompletionContext(uri, dialect, tables);
  }, [dialect, tables]);

  useEffect(() => {
    const editor = editorRef.current;
    return () => {
      const uri = editor?.getModel()?.uri.toString();
      if (uri) clearModelCompletionContext(uri);
    };
  }, []);

  // Show validation diagnostics as editor markers.
  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    monaco.editor.setModelMarkers(
      model,
      "sql-studio",
      diagnostics.map((d) => ({
        message: d.message,
        severity:
          d.severity === "error"
            ? monaco.MarkerSeverity.Error
            : d.severity === "warning"
              ? monaco.MarkerSeverity.Warning
              : monaco.MarkerSeverity.Info,
        startLineNumber: d.line,
        startColumn: d.column,
        endLineNumber: d.endLine ?? d.line,
        endColumn: Math.max(d.endColumn ?? d.column + 1, d.column + 1),
      })),
    );
  }, [diagnostics, value]);

  return (
    <div className="h-full w-full" data-testid="sql-editor">
      <Editor
        defaultValue={value}
        path={path}
        language={getDialect(dialect).monacoLanguage}
        theme={theme === "dark" ? "vs-dark" : "vs"}
        onChange={(v) => {
          const next = v ?? "";
          emitted.current = [...emitted.current.slice(-49), next];
          onChange?.(next);
        }}
        onMount={handleMount}
        loading={<div className="text-muted-foreground p-4 text-sm">Loading editor…</div>}
        options={{
          readOnly,
          ariaLabel,
          fontSize: prefs.editorFontSize,
          tabSize: prefs.editorTabSize,
          wordWrap: readOnly || prefs.editorWordWrap ? "on" : "off",
          minimap: { enabled: !minimal && prefs.editorMinimap },
          lineNumbers: "on",
          folding: true,
          showFoldingControls: "mouseover",
          scrollBeyondLastLine: false,
          automaticLayout: true,
          renderLineHighlight: minimal ? "none" : "line",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
          padding: { top: 8 },
          fixedOverflowWidgets: true,
          quickSuggestions: { other: true, comments: false, strings: false },
          suggestOnTriggerCharacters: true,
          acceptSuggestionOnEnter: "off",
          tabCompletion: "on",
        }}
      />
    </div>
  );
}
