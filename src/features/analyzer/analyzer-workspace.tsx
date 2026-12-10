"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CircleAlert, Info, Loader2, ScanSearch, ShieldAlert } from "lucide-react";
import { DialectSelect } from "@/components/common/dialect-select";
import { FileButton } from "@/components/common/file-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { SqlEditor } from "@/features/editor/sql-editor";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { usePreferences } from "@/hooks/use-preferences";
import { analyzeSql, type AnalysisReport, type Finding } from "@/lib/sql/analyzer";
import { cn, errorMessage } from "@/lib/utils";
import type { DialectId } from "@/types/sql";
import { readSqlFile } from "@/utils/files";
import { toast } from "sonner";

const SAMPLE = `SELECT * FROM orders o, customers c WHERE o.customer_id = c.id AND c.email LIKE '%@example.com';

UPDATE products SET price = price * 1.1;

DELETE FROM users WHERE last_login = NULL;

SELECT c.name, COUNT(*) AS order_count
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE c.id NOT IN (SELECT customer_id FROM orders WHERE status = 'cancelled')
GROUP BY c.name
ORDER BY 2 DESC;`;

function FindingIcon({ severity }: { severity: Finding["severity"] }) {
  if (severity === "danger" || severity === "error")
    return <ShieldAlert className="text-destructive size-4 shrink-0" aria-label="High risk" />;
  if (severity === "warning")
    return <AlertTriangle className="text-warning size-4 shrink-0" aria-label="Warning" />;
  return <Info className="text-primary size-4 shrink-0" aria-label="Suggestion" />;
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-md border px-2 py-1.5">
      <p className="text-muted-foreground text-[10px] uppercase">{label}</p>
      <p className="text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function AnalyzerWorkspace() {
  const [prefs] = usePreferences();
  const [dialect, setDialect] = useState<DialectId>(prefs.defaultDialect);
  const [sql, setSql] = useState(SAMPLE);
  const debounced = useDebouncedValue(sql, 400);
  const [report, setReport] = useState<{
    key: string;
    value: AnalysisReport | null;
    error: string | null;
  }>({ key: "", value: null, error: null });
  const key = `${dialect}:${debounced}`;
  const analyzing = report.key !== key;

  useEffect(() => {
    let cancelled = false;
    analyzeSql(debounced, dialect)
      .then((value) => !cancelled && setReport({ key, value, error: null }))
      .catch((e) => !cancelled && setReport({ key, value: null, error: errorMessage(e) }));
    return () => {
      cancelled = true;
    };
  }, [debounced, dialect, key]);

  const value = report.value;

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <Alert variant="info">
        <Info className="text-primary" />
        <AlertTitle>Static analysis only</AlertTitle>
        <AlertDescription>
          Findings are suggestions based on the SQL text. This is not an execution plan and not a
          performance guarantee — only a real database engine with your data can tell that. SQL is
          never executed here.
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-2" aria-label="SQL to analyze">
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="an-dialect">Dialect</Label>
              <DialectSelect id="an-dialect" value={dialect} onChange={setDialect} />
            </div>
            <FileButton
              accept=".sql,.txt"
              onFile={async (file) => {
                try {
                  setSql((await readSqlFile(file)).text);
                } catch (error) {
                  toast.error(errorMessage(error));
                }
              }}
            >
              Import .sql
            </FileButton>
            <Button size="sm" variant="ghost" onClick={() => setSql(SAMPLE)}>
              Load example
            </Button>
          </div>
          <div className="h-[520px] overflow-hidden rounded-lg border">
            <SqlEditor
              path="analyzer.sql"
              value={sql}
              onChange={setSql}
              dialect={dialect}
              ariaLabel="SQL to analyze"
            />
          </div>
        </section>

        <section
          className="flex min-w-0 flex-col gap-3"
          aria-label="Analysis report"
          aria-busy={analyzing}
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-medium">Report</h2>
            {analyzing && (
              <Loader2
                className="text-muted-foreground size-4 animate-spin"
                aria-label="Analyzing"
              />
            )}
            {value && (
              <>
                <Badge variant="outline">{value.statements.length} statements</Badge>
                <Badge variant={value.totals.danger ? "destructive" : "outline"}>
                  {value.totals.danger} high risk
                </Badge>
                <Badge variant={value.totals.warning ? "warning" : "outline"}>
                  {value.totals.warning} warnings
                </Badge>
                <Badge variant="outline">{value.totals.info} suggestions</Badge>
              </>
            )}
          </div>
          {report.error && <p className="text-destructive text-sm">{report.error}</p>}
          {value && !value.parserAvailable && (
            <p className="text-muted-foreground text-xs">
              No parser is bundled for standard SQL, so referenced tables and columns are not
              listed. Pattern checks still run.
            </p>
          )}
          {value && value.statements.length === 0 && (
            <div className="text-muted-foreground flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-sm">
              <ScanSearch className="size-6" /> Enter SQL to analyze.
            </div>
          )}
          <div className="flex max-h-[560px] flex-col gap-3 overflow-auto pr-1">
            {value?.statements.map((s) => (
              <Card key={s.index} className="gap-3 py-4" data-testid="statement-analysis">
                <CardHeader className="flex flex-row flex-wrap items-center gap-2 px-4">
                  <CardTitle className="text-sm">Statement {s.index + 1}</CardTitle>
                  <Badge variant={s.destructive ? "warning" : "secondary"}>{s.type}</Badge>
                  <span className="text-muted-foreground text-xs">line {s.line}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "ml-auto",
                      s.metrics.level === "high" && "border-destructive text-destructive",
                      s.metrics.level === "medium" && "border-warning",
                    )}
                    title="Heuristic score from joins, subqueries, nesting, CTEs, conditions and aggregates"
                  >
                    Complexity: {s.metrics.level}
                  </Badge>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 px-4">
                  <pre className="bg-muted/50 max-h-24 overflow-auto rounded p-2 font-mono text-[11px]">
                    {s.text}
                  </pre>
                  {s.findings.length > 0 ? (
                    <ul className="flex flex-col gap-2">
                      {s.findings.map((f, i) => (
                        <li key={i} className="flex gap-2 text-sm">
                          <FindingIcon severity={f.severity} />
                          <div>
                            <p className="font-medium">
                              {f.title}{" "}
                              <span className="text-muted-foreground text-xs font-normal">
                                (line {f.line})
                              </span>
                            </p>
                            <p className="text-muted-foreground text-xs">{f.detail}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground flex items-center gap-2 text-xs">
                      <CircleAlert className="size-3.5" /> No risky patterns detected.
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    <Metric label="Joins" value={s.metrics.joins} />
                    <Metric label="Subqueries" value={s.metrics.subqueries} />
                    <Metric label="Nesting" value={s.metrics.maxNestingDepth} />
                    <Metric label="CTEs" value={s.metrics.ctes} />
                    <Metric label="Conditions" value={s.metrics.conditions} />
                    <Metric label="Aggregates" value={s.metrics.aggregates} />
                    <Metric label="Window fns" value={s.metrics.windowFunctions} />
                    <Metric label="Set ops" value={s.metrics.unions} />
                  </div>
                  <div className="grid gap-1 text-xs">
                    <p>
                      <span className="font-medium">Tables: </span>
                      {s.tables ? (
                        s.tables.length ? (
                          s.tables.join(", ")
                        ) : (
                          "none"
                        )
                      ) : (
                        <span className="text-muted-foreground">
                          not available
                          {s.parseError ? " (the parser could not read this statement)" : ""}
                        </span>
                      )}
                    </p>
                    <p>
                      <span className="font-medium">Columns: </span>
                      {s.columns ? (
                        s.columns.length ? (
                          s.columns.join(", ")
                        ) : (
                          "none"
                        )
                      ) : (
                        <span className="text-muted-foreground">not available</span>
                      )}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
