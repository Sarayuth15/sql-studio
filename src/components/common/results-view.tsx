"use client";

import { useState } from "react";
import { CircleX, Download, Loader2, TableIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ExecutionResult, StatementResult } from "@/features/playground/engine";
import { cn, formatDuration } from "@/lib/utils";
import { safeFileName, toCsv, toJson } from "@/utils/export";
import { downloadText } from "@/utils/files";

function Cell({ value }: { value: unknown }) {
  if (value === null || value === undefined)
    return <span className="text-muted-foreground italic">NULL</span>;
  if (typeof value === "number") return <span className="tabular-nums">{value}</span>;
  return <>{String(value)}</>;
}

export function ResultTable({
  result,
  className,
}: {
  result: StatementResult;
  className?: string;
}) {
  return (
    <div className={cn("overflow-auto", className)}>
      <table
        className="w-full border-separate border-spacing-0 font-mono text-xs"
        aria-label="Query results"
      >
        <thead className="bg-muted sticky top-0 z-10">
          <tr>
            <th
              scope="col"
              className="text-muted-foreground w-10 border-r border-b px-2 py-1.5 text-right font-medium"
            >
              #
            </th>
            {result.columns.map((c, i) => (
              <th
                key={`${c}-${i}`}
                scope="col"
                className="border-r border-b px-2 py-1.5 text-left font-semibold whitespace-nowrap"
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row, r) => (
            <tr key={r} className="hover:bg-accent/50">
              <td className="text-muted-foreground border-r border-b px-2 py-1 text-right tabular-nums">
                {r + 1}
              </td>
              {row.map((value, c) => (
                <td
                  key={c}
                  className="max-w-96 truncate border-r border-b px-2 py-1 whitespace-nowrap"
                  title={value === null ? "NULL" : String(value)}
                >
                  <Cell value={value} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {result.rows.length === 0 && (
        <p className="text-muted-foreground p-3 text-xs">The query returned no rows.</p>
      )}
    </div>
  );
}

export function ResultsView({
  result,
  running,
  emptyHint = "Run a query to see results here.",
  fileBase = "query-results",
}: {
  result: ExecutionResult | null;
  running?: boolean;
  emptyHint?: string;
  fileBase?: string;
}) {
  const [active, setActive] = useState(0);
  const index = result ? Math.min(active, Math.max(result.results.length - 1, 0)) : 0;
  const current = result?.results[index];

  if (running) {
    return (
      <div
        className="text-muted-foreground flex h-full items-center justify-center gap-2 text-sm"
        role="status"
      >
        <Loader2 className="size-4 animate-spin" /> Running query…
      </div>
    );
  }
  if (!result) {
    return (
      <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm">
        <TableIcon className="size-6" aria-hidden />
        {emptyHint}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="results-view">
      <div className="flex flex-wrap items-center gap-2 border-b px-2 py-1.5 text-xs">
        {result.results.length > 1 &&
          result.results.map((_, i) => (
            <Button
              key={i}
              size="sm"
              variant={i === index ? "secondary" : "ghost"}
              className="h-6 px-2 text-xs"
              onClick={() => setActive(i)}
            >
              Result {i + 1}
            </Button>
          ))}
        <span className="text-muted-foreground" role="status">
          {result.ok ? "Success" : "Failed"} · {formatDuration(result.durationMs)}
          {current ? ` · ${current.totalRows} row${current.totalRows === 1 ? "" : "s"}` : ""}
          {result.rowsModified > 0
            ? ` · ${result.rowsModified} row${result.rowsModified === 1 ? "" : "s"} changed`
            : ""}
        </span>
        {current && (
          <div className="ml-auto flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-xs"
              onClick={() =>
                downloadText(
                  safeFileName(fileBase, "csv"),
                  toCsv(current.columns, current.rows),
                  "text/csv",
                )
              }
            >
              <Download className="size-3" /> CSV
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-xs"
              onClick={() =>
                downloadText(
                  safeFileName(fileBase, "json"),
                  toJson(current.columns, current.rows),
                  "application/json",
                )
              }
            >
              <Download className="size-3" /> JSON
            </Button>
          </div>
        )}
      </div>
      {result.error && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive flex items-start gap-2 border-b px-3 py-2 text-sm"
        >
          <CircleX className="mt-0.5 size-4 shrink-0" />
          <span className="font-mono text-xs break-all">{result.error}</span>
        </div>
      )}
      {current ? (
        <>
          <ResultTable result={current} className="min-h-0 flex-1" />
          {current.truncated && (
            <p className="text-muted-foreground border-t px-3 py-1 text-xs">
              Showing the first {current.rows.length.toLocaleString()} of{" "}
              {current.totalRows.toLocaleString()} rows. Exports include the displayed rows only.
            </p>
          )}
        </>
      ) : (
        result.ok && (
          <p className="text-muted-foreground p-3 text-sm">
            Statement executed. {result.rowsModified} row{result.rowsModified === 1 ? "" : "s"}{" "}
            changed.
          </p>
        )
      )}
    </div>
  );
}
