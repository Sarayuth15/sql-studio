"use client";

import { useState } from "react";
import { ChevronRight, Columns3, KeyRound, Loader2, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TableInfo } from "./engine";

/** Tree of tables and columns in the in-browser database. */
export function SchemaExplorer({
  tables,
  loading,
  onInsert,
  className,
}: {
  tables: TableInfo[];
  loading?: boolean;
  onInsert?: (text: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (loading && tables.length === 0) {
    return (
      <div className="text-muted-foreground flex items-center gap-2 p-3 text-xs" role="status">
        <Loader2 className="size-3 animate-spin" /> Loading schema…
      </div>
    );
  }
  if (tables.length === 0)
    return <p className="text-muted-foreground p-3 text-xs">The database has no tables.</p>;

  return (
    <ul className={cn("flex flex-col text-sm", className)} aria-label="Database schema">
      {tables.map((t) => {
        const expanded = open[t.name] ?? false;
        return (
          <li key={t.name}>
            <div className="hover:bg-accent flex items-center gap-1 rounded px-1">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
                aria-expanded={expanded}
                onClick={() => setOpen((o) => ({ ...o, [t.name]: !expanded }))}
              >
                <ChevronRight
                  className={cn("size-3.5 shrink-0 transition-transform", expanded && "rotate-90")}
                  aria-hidden
                />
                <Table2 className="text-primary size-3.5 shrink-0" aria-hidden />
                <span className="truncate font-mono text-xs">{t.name}</span>
                {t.rowCount !== null && (
                  <span className="text-muted-foreground ml-auto text-[10px] tabular-nums">
                    {t.rowCount}
                  </span>
                )}
              </button>
              {onInsert && (
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground rounded px-1 text-[10px]"
                  onClick={() => onInsert(t.name)}
                  aria-label={`Insert table name ${t.name}`}
                >
                  +
                </button>
              )}
            </div>
            {expanded && (
              <ul className="ml-6 border-l pl-2">
                {t.columns.map((c) => (
                  <li key={c.name}>
                    <button
                      type="button"
                      disabled={!onInsert}
                      onClick={() => onInsert?.(c.name)}
                      className="hover:bg-accent flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left text-xs disabled:hover:bg-transparent"
                    >
                      {c.primaryKey ? (
                        <KeyRound className="text-warning size-3" aria-label="Primary key" />
                      ) : (
                        <Columns3 className="text-muted-foreground size-3" aria-hidden />
                      )}
                      <span className="font-mono">{c.name}</span>
                      <span className="text-muted-foreground ml-auto text-[10px]">
                        {c.type || "ANY"}
                        {c.notNull ? " · NOT NULL" : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
