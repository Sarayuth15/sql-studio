"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { usePreferences } from "@/hooks/use-preferences";
import { findDestructiveStatements } from "@/lib/sql/analyzer";
import type { HistoryRecord } from "@/lib/db";
import type { ExecutionResult } from "./engine";
import { executeSql } from "./engine-store";
import { addHistory } from "./history";

/**
 * Runs SQL on the shared in-browser SQLite database. Statements that change or
 * remove data/schema need confirmation first (configurable in Settings).
 */
export function useRunSql(source: HistoryRecord["source"]) {
  const [prefs] = usePreferences();
  const [result, setResult] = useState<ExecutionResult | null>(null);
  const [running, setRunning] = useState(false);
  const [pending, setPending] = useState<{
    sql: string;
    statements: { type: string; text: string }[];
  } | null>(null);

  const execute = useCallback(
    async (sql: string) => {
      setRunning(true);
      try {
        const res = await executeSql(sql);
        setResult(res);
        const rowCount = res.results.reduce((n, r) => n + r.totalRows, 0);
        addHistory({
          sql,
          source,
          durationMs: res.durationMs,
          ok: res.ok,
          error: res.error,
          rowCount,
        }).catch(() => {
          /* history is best-effort */
        });
        return res;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const failed: ExecutionResult = {
          ok: false,
          results: [],
          rowsModified: 0,
          durationMs: 0,
          error: message,
        };
        setResult(failed);
        toast.error(message);
        return failed;
      } finally {
        setRunning(false);
      }
    },
    [source],
  );

  const run = useCallback(
    (sql: string) => {
      if (!sql.trim()) {
        toast.info("There is no SQL to run.");
        return;
      }
      const destructive = findDestructiveStatements(sql);
      if (prefs.confirmDestructive && destructive.length > 0) {
        setPending({ sql, statements: destructive });
        return;
      }
      void execute(sql);
    },
    [execute, prefs.confirmDestructive],
  );

  const confirmDialog = (
    <ConfirmDialog
      open={pending !== null}
      onOpenChange={(open) => !open && setPending(null)}
      title="Run statements that change data?"
      destructive
      confirmLabel="Run anyway"
      description={
        <div className="space-y-2">
          <p>
            This script changes or removes data in the{" "}
            <strong>local in-browser sample database</strong>. No real database is affected, and you
            can restore the sample data with &quot;Reset database&quot; in the Playground.
          </p>
          <ul className="max-h-40 list-disc space-y-1 overflow-auto pl-5 font-mono text-xs">
            {pending?.statements.map((s, i) => (
              <li key={i}>
                <span className="font-semibold">{s.type}</span>:{" "}
                {s.text.length > 120 ? `${s.text.slice(0, 117)}…` : s.text}
              </li>
            ))}
          </ul>
        </div>
      }
      onConfirm={() => {
        const sql = pending?.sql;
        setPending(null);
        if (sql) void execute(sql);
      }}
    />
  );

  return { run, running, result, setResult, confirmDialog };
}
