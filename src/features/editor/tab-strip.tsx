"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { EditorTabRecord } from "@/lib/db";
import { cn } from "@/lib/utils";

export function TabStrip({
  tabs,
  activeId,
  onSelect,
  onClose,
  onRename,
  onAdd,
}: {
  tabs: EditorTabRecord[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onAdd: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const commit = () => {
    if (editing && draft.trim()) onRename(editing, draft.trim().slice(0, 60));
    setEditing(null);
  };

  return (
    <div className="bg-muted/40 flex min-w-0 items-end gap-0.5 overflow-x-auto border-b px-1 pt-1">
      <div role="tablist" aria-label="Editor tabs" className="flex min-w-0 items-end gap-0.5">
        {tabs.map((tab) => {
          const active = tab.id === activeId;
          return (
            <div
              key={tab.id}
              className={cn(
                "group flex h-8 max-w-52 shrink-0 items-center gap-1 rounded-t-md border border-b-0 px-2 text-xs",
                active
                  ? "bg-background font-medium"
                  : "text-muted-foreground hover:bg-background/60 border-transparent",
              )}
            >
              {editing === tab.id ? (
                <input
                  autoFocus
                  aria-label="Tab name"
                  className="bg-background focus:ring-ring w-32 rounded border px-1 text-xs outline-none focus:ring-1"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={commit}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commit();
                    if (e.key === "Escape") setEditing(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className="truncate py-1 outline-none focus-visible:underline"
                  onClick={() => onSelect(tab.id)}
                  onDoubleClick={() => {
                    setEditing(tab.id);
                    setDraft(tab.title);
                  }}
                  title={`${tab.title} — double-click to rename`}
                >
                  {tab.title}
                </button>
              )}
              <button
                type="button"
                className="hover:bg-accent rounded p-0.5 opacity-60 hover:opacity-100"
                onClick={() => onClose(tab.id)}
                aria-label={`Close ${tab.title}`}
              >
                <X className="size-3" />
              </button>
            </div>
          );
        })}
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="mb-0.5 size-7 shrink-0"
        onClick={onAdd}
        aria-label="New tab"
      >
        <Plus />
      </Button>
    </div>
  );
}
