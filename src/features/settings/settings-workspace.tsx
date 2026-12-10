"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { DatabaseZap, Download, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DialectSelect } from "@/components/common/dialect-select";
import { FileButton } from "@/components/common/file-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { usePreferences } from "@/hooks/use-preferences";
import { useStorageStatus } from "@/hooks/use-storage-status";
import { createBackup, restoreBackup } from "@/lib/backup";
import { clearAllData, getDb } from "@/lib/db";
import { resetPreferences, type Preferences } from "@/lib/preferences";
import { errorMessage } from "@/lib/utils";
import { downloadText, readJsonFile } from "@/utils/files";

function Row({
  label,
  description,
  htmlFor,
  children,
}: {
  label: string;
  description?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-0">
      <div className="min-w-0">
        <Label htmlFor={htmlFor}>{label}</Label>
        {description && <p className="text-muted-foreground mt-1 text-xs">{description}</p>}
      </div>
      {children}
    </div>
  );
}

function ChoiceSelect<T extends string>({
  id,
  value,
  options,
  onChange,
}: {
  id: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger id={id} size="sm" className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function SettingsWorkspace() {
  const [prefs, setPrefs] = usePreferences();
  const storage = useStorageStatus();
  const [confirmClear, setConfirmClear] = useState(false);
  const counts = useLiveQuery(async () => {
    try {
      const db = getDb();
      const [snippets, folders, projects, tabs, history] = await Promise.all([
        db.snippets.count(),
        db.folders.count(),
        db.schemaProjects.count(),
        db.editorTabs.count(),
        db.history.count(),
      ]);
      return { snippets, folders, projects, tabs, history };
    } catch {
      return null;
    }
  }, []);

  const set = (update: Partial<Preferences>) => {
    if (!setPrefs(update))
      toast.warning("Preferences apply now but could not be saved: localStorage is unavailable.");
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-4 md:p-6">
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Stored in this browser&apos;s localStorage.</CardDescription>
        </CardHeader>
        <CardContent>
          <Row label="Theme" htmlFor="set-theme">
            <ChoiceSelect
              id="set-theme"
              value={prefs.theme}
              onChange={(theme) => set({ theme })}
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </Row>
          <Row
            label="Editor theme"
            description="Follow the app theme or force a Monaco theme."
            htmlFor="set-editor-theme"
          >
            <ChoiceSelect
              id="set-editor-theme"
              value={prefs.editorTheme}
              onChange={(editorTheme) => set({ editorTheme })}
              options={[
                { value: "auto", label: "Follow app" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </Row>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Editor &amp; SQL</CardTitle>
        </CardHeader>
        <CardContent>
          <Row
            label="Default dialect"
            description="Used for new editor tabs and tools."
            htmlFor="set-dialect"
          >
            <DialectSelect
              id="set-dialect"
              value={prefs.defaultDialect}
              onChange={(defaultDialect) => set({ defaultDialect })}
            />
          </Row>
          <Row label="Font size" htmlFor="set-font">
            <ChoiceSelect
              id="set-font"
              value={String(prefs.editorFontSize)}
              onChange={(v) => set({ editorFontSize: Number(v) })}
              options={[12, 13, 14, 15, 16, 18, 20].map((n) => ({
                value: String(n),
                label: `${n}px`,
              }))}
            />
          </Row>
          <Row label="Tab size" htmlFor="set-tab">
            <ChoiceSelect
              id="set-tab"
              value={String(prefs.editorTabSize)}
              onChange={(v) => set({ editorTabSize: v === "4" ? 4 : 2 })}
              options={[
                { value: "2", label: "2 spaces" },
                { value: "4", label: "4 spaces" },
              ]}
            />
          </Row>
          <Row label="Keyword case when formatting in the editor" htmlFor="set-case">
            <ChoiceSelect
              id="set-case"
              value={prefs.keywordCase}
              onChange={(keywordCase) => set({ keywordCase })}
              options={[
                { value: "upper", label: "UPPERCASE" },
                { value: "lower", label: "lowercase" },
                { value: "preserve", label: "Preserve" },
              ]}
            />
          </Row>
          <Row label="Word wrap" htmlFor="set-wrap">
            <Switch
              id="set-wrap"
              checked={prefs.editorWordWrap}
              onCheckedChange={(editorWordWrap) => set({ editorWordWrap })}
            />
          </Row>
          <Row label="Minimap" htmlFor="set-minimap">
            <Switch
              id="set-minimap"
              checked={prefs.editorMinimap}
              onCheckedChange={(editorMinimap) => set({ editorMinimap })}
            />
          </Row>
          <Row
            label="Confirm before running statements that change data"
            description="Applies to UPDATE, DELETE, DROP, TRUNCATE, ALTER and MERGE in the local playground."
            htmlFor="set-confirm"
          >
            <Switch
              id="set-confirm"
              checked={prefs.confirmDestructive}
              onCheckedChange={(confirmDestructive) => set({ confirmDestructive })}
            />
          </Row>
          <div className="pt-3">
            <Button size="sm" variant="outline" onClick={() => resetPreferences()}>
              <RotateCcw /> Reset preferences
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Local data</CardTitle>
          <CardDescription>
            Snippets, folders, schema projects, editor tabs and query history are kept in IndexedDB
            in this browser only. SQL Studio never stores database passwords or connection strings
            and never sends your SQL to a server.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="flex items-center gap-2 text-sm">
            <DatabaseZap className="text-muted-foreground size-4" />
            {storage.status === "available"
              ? counts
                ? `${counts.snippets} snippets · ${counts.folders} folders · ${counts.projects} schema projects · ${counts.tabs} editor tabs · ${counts.history} history entries`
                : "Counting…"
              : storage.status === "checking"
                ? "Checking storage…"
                : `Storage unavailable: ${storage.error}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={storage.status !== "available"}
              onClick={async () => {
                try {
                  downloadText(
                    `sql-studio-backup-${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(await createBackup(), null, 2),
                    "application/json",
                  );
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              }}
            >
              <Download /> Export backup
            </Button>
            <FileButton
              accept=".json"
              disabled={storage.status !== "available"}
              onFile={async (file) => {
                try {
                  const r = await restoreBackup(await readJsonFile(file));
                  toast.success(
                    `Restored ${r.snippets} snippets, ${r.projects} schema projects and ${r.tabs} tabs`,
                  );
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              }}
            >
              Import backup
            </FileButton>
            <Button
              size="sm"
              variant="destructive"
              disabled={storage.status !== "available"}
              onClick={() => setConfirmClear(true)}
            >
              <Trash2 /> Delete all saved data
            </Button>
          </div>
          <p className="text-muted-foreground flex items-start gap-2 text-xs">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
            Imports are validated before anything is written, and imported SQL is never executed
            automatically.
          </p>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        destructive
        title="Delete all saved data?"
        description="This permanently removes every snippet, folder, schema project, editor tab and history entry stored by SQL Studio in this browser. Export a backup first if you might need them."
        confirmLabel="Delete everything"
        onConfirm={async () => {
          setConfirmClear(false);
          try {
            await clearAllData();
            toast.success("All saved data deleted");
          } catch (error) {
            toast.error(errorMessage(error));
          }
        }}
      />
    </div>
  );
}
