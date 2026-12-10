"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Code2,
  Download,
  FileCode2,
  Folder,
  FolderPlus,
  Inbox,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { CopyButton } from "@/components/common/copy-button";
import { EmptyState } from "@/components/common/empty-state";
import { FileButton } from "@/components/common/file-button";
import { SqlCodeBlock } from "@/components/common/sql-code-block";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDialect } from "@/config/dialects";
import { openInEditor } from "@/features/editor/tabs-repository";
import type { FolderRecord, SnippetRecord } from "@/lib/db";
import { cn, errorMessage, formatRelativeTime } from "@/lib/utils";
import { folderNameSchema } from "@/schemas/snippets";
import { downloadText, readJsonFile } from "@/utils/files";
import {
  createFolder,
  deleteFolder,
  deleteSnippet,
  exportSnippets,
  filterSnippets,
  importSnippets,
  listFolders,
  listSnippets,
  renameFolder,
  toggleFavorite,
} from "./repository";
import { SnippetFormDialog } from "./snippet-form-dialog";

type FolderFilter = "all" | "favorites" | "unfiled" | string;

export function SnippetsWorkspace() {
  const router = useRouter();
  const data = useLiveQuery(async () => {
    try {
      const [snippets, folders] = await Promise.all([listSnippets(), listFolders()]);
      return { ok: true as const, snippets, folders };
    } catch (error) {
      return { ok: false as const, error: errorMessage(error) };
    }
  }, []);
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState<FolderFilter>("all");
  const [tag, setTag] = useState<string | null>(null);
  const [editing, setEditing] = useState<SnippetRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<SnippetRecord | null>(null);
  const [folderDialog, setFolderDialog] = useState<{
    mode: "create" | "rename";
    folder?: FolderRecord;
  } | null>(null);
  const [folderName, setFolderName] = useState("");
  const [folderToDelete, setFolderToDelete] = useState<FolderRecord | null>(null);

  const snippets = useMemo(() => (data?.ok ? data.snippets : []), [data]);
  const folders = useMemo(() => (data?.ok ? data.folders : []), [data]);
  const tags = useMemo(
    () => Array.from(new Set(snippets.flatMap((s) => s.tags))).sort(),
    [snippets],
  );
  const visible = useMemo(
    () =>
      filterSnippets(snippets, {
        query,
        tag,
        favoritesOnly: folder === "favorites",
        folderId:
          folder === "all" || folder === "favorites" ? "all" : folder === "unfiled" ? null : folder,
      }),
    [snippets, query, tag, folder],
  );

  const run = async (action: () => Promise<unknown>, success?: string) => {
    try {
      await action();
      if (success) toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const exportAll = async (ids?: string[], name = "sql-studio-snippets.json") => {
    await run(async () =>
      downloadText(name, JSON.stringify(await exportSnippets(ids), null, 2), "application/json"),
    );
  };

  const folderItem = (id: FolderFilter, label: string, icon: React.ReactNode, count: number) => (
    <button
      type="button"
      onClick={() => setFolder(id)}
      aria-current={folder === id ? "true" : undefined}
      className={cn(
        "hover:bg-accent flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
        folder === id && "bg-accent font-medium",
      )}
    >
      {icon}
      <span className="flex-1 truncate">{label}</span>
      <span className="text-muted-foreground text-xs tabular-nums">{count}</span>
    </button>
  );

  if (data && !data.ok) {
    return (
      <div className="p-6">
        <EmptyState
          icon={FileCode2}
          title="Snippets are unavailable"
          description={`Browser storage could not be opened: ${data.error}`}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-4 md:flex-row md:p-6">
      <aside className="flex shrink-0 flex-col gap-3 md:w-56" aria-label="Snippet folders">
        <nav className="flex flex-col gap-0.5">
          {folderItem("all", "All snippets", <FileCode2 className="size-4" />, snippets.length)}
          {folderItem(
            "favorites",
            "Favorites",
            <Star className="size-4" />,
            snippets.filter((s) => s.favorite).length,
          )}
          {folderItem(
            "unfiled",
            "Unfiled",
            <Inbox className="size-4" />,
            snippets.filter((s) => !s.folderId).length,
          )}
        </nav>
        <div>
          <div className="flex items-center justify-between px-2 pb-1">
            <p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
              Folders
            </p>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-6"
              aria-label="New folder"
              onClick={() => {
                setFolderName("");
                setFolderDialog({ mode: "create" });
              }}
            >
              <FolderPlus className="size-3.5" />
            </Button>
          </div>
          {folders.length === 0 && (
            <p className="text-muted-foreground px-2 text-xs">No folders yet.</p>
          )}
          {folders.map((f) => (
            <div key={f.id} className="group flex items-center">
              {folderItem(
                f.id,
                f.name,
                <Folder className="size-4" />,
                snippets.filter((s) => s.folderId === f.id).length,
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-7"
                    aria-label={`Folder actions for ${f.name}`}
                  >
                    <MoreHorizontal className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => {
                      setFolderName(f.name);
                      setFolderDialog({ mode: "rename", folder: f });
                    }}
                  >
                    <Pencil /> Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => setFolderToDelete(f)}>
                    <Trash2 /> Delete folder
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </div>
        {tags.length > 0 && (
          <div>
            <p className="text-muted-foreground px-2 pb-1 text-[11px] font-semibold tracking-wide uppercase">
              Tags
            </p>
            <div className="flex flex-wrap gap-1 px-2">
              {tags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTag(tag === t ? null : t)}
                  aria-pressed={tag === t}
                >
                  <Badge variant={tag === t ? "default" : "outline"}>
                    <Tag /> {t}
                  </Badge>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>

      <section className="flex min-w-0 flex-1 flex-col gap-3" aria-label="Snippets">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 size-4" />
            <Input
              className="pl-8"
              placeholder="Search titles, SQL, descriptions and tags"
              aria-label="Search snippets"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus /> New snippet
          </Button>
          <FileButton
            accept=".json"
            onFile={(file) =>
              run(async () => {
                const summary = await importSnippets(await readJsonFile(file));
                toast.success(
                  `Imported ${summary.imported} snippet${summary.imported === 1 ? "" : "s"}${summary.foldersCreated ? ` and ${summary.foldersCreated} folder(s)` : ""}`,
                );
              })
            }
          >
            Import
          </FileButton>
          <Button
            variant="outline"
            size="sm"
            disabled={snippets.length === 0}
            onClick={() => exportAll()}
          >
            <Download /> Export all
          </Button>
        </div>

        {data === undefined ? (
          <p className="text-muted-foreground text-sm" role="status">
            Loading snippets…
          </p>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={FileCode2}
            title={snippets.length === 0 ? "No snippets yet" : "No snippets match"}
            description={
              snippets.length === 0
                ? "Save SQL you reuse. Snippets stay in this browser; export them to back up or share."
                : "Try a different search, folder or tag."
            }
          />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {visible.map((s) => (
              <li
                key={s.id}
                className="bg-card flex min-w-0 flex-col gap-2 rounded-lg border p-3"
                data-testid="snippet-card"
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-medium">{s.title}</h3>
                    {s.description && (
                      <p className="text-muted-foreground line-clamp-2 text-xs">{s.description}</p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={
                      s.favorite ? `Unmark ${s.title} as favorite` : `Mark ${s.title} as favorite`
                    }
                    aria-pressed={s.favorite}
                    onClick={() => run(() => toggleFavorite(s.id))}
                  >
                    <Star className={cn(s.favorite && "fill-warning text-warning")} />
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.title}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => {
                          setEditing(s);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          exportAll(
                            [s.id],
                            `${s.title.replace(/[^\w-]+/g, "-").slice(0, 40) || "snippet"}.json`,
                          )
                        }
                      >
                        <Download /> Export
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          downloadText(
                            `${s.title.replace(/[^\w-]+/g, "-").slice(0, 40) || "snippet"}.sql`,
                            s.sql,
                            "application/sql",
                          )
                        }
                      >
                        <Download /> Download .sql
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(s)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <SqlCodeBlock
                  sql={
                    s.sql.split("\n").slice(0, 6).join("\n") +
                    (s.sql.split("\n").length > 6 ? "\n…" : "")
                  }
                  className="max-h-40 text-xs"
                />
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="secondary">{getDialect(s.dialect).shortLabel}</Badge>
                  {s.folderId && (
                    <Badge variant="outline">
                      {folders.find((f) => f.id === s.folderId)?.name ?? "Folder"}
                    </Badge>
                  )}
                  {s.tags.map((t) => (
                    <Badge key={t} variant="outline">
                      #{t}
                    </Badge>
                  ))}
                  <span className="text-muted-foreground ml-auto">
                    {formatRelativeTime(s.updatedAt)}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      run(async () => {
                        await openInEditor({ title: s.title, sql: s.sql, dialect: s.dialect });
                        router.push("/editor");
                      })
                    }
                  >
                    <Code2 /> Open in Editor
                  </Button>
                  <CopyButton text={s.sql} label="Copy" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SnippetFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        snippet={editing}
        folders={folders}
        initial={{
          folderId:
            folder !== "all" && folder !== "favorites" && folder !== "unfiled" ? folder : null,
          dialect: "postgresql",
        }}
      />

      <Dialog open={folderDialog !== null} onOpenChange={(open) => !open && setFolderDialog(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {folderDialog?.mode === "rename" ? "Rename folder" : "New folder"}
            </DialogTitle>
            <DialogDescription>Folders help you group related snippets.</DialogDescription>
          </DialogHeader>
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = folderNameSchema.safeParse(folderName);
              if (!parsed.success) {
                toast.error(parsed.error.issues[0]?.message ?? "Invalid name");
                return;
              }
              const target = folderDialog;
              setFolderDialog(null);
              if (target?.mode === "rename" && target.folder)
                void run(() => renameFolder(target.folder!.id, parsed.data), "Folder renamed");
              else void run(() => createFolder(parsed.data), "Folder created");
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="folder-name">Name</Label>
              <Input
                id="folder-name"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                autoFocus
                maxLength={60}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setFolderDialog(null)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete "${toDelete?.title}"?`}
        description="The snippet is removed from this browser. This cannot be undone."
        destructive
        confirmLabel="Delete"
        onConfirm={() => {
          const target = toDelete;
          setToDelete(null);
          if (target) void run(() => deleteSnippet(target.id), "Snippet deleted");
        }}
      />
      <ConfirmDialog
        open={folderToDelete !== null}
        onOpenChange={(open) => !open && setFolderToDelete(null)}
        title={`Delete folder "${folderToDelete?.name}"?`}
        description="Snippets in this folder are kept and moved to Unfiled."
        destructive
        confirmLabel="Delete folder"
        onConfirm={() => {
          const target = folderToDelete;
          setFolderToDelete(null);
          if (target) {
            if (folder === target.id) setFolder("all");
            void run(() => deleteFolder(target.id), "Folder deleted");
          }
        }}
      />
    </div>
  );
}
