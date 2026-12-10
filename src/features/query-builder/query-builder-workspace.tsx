"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Code2, Loader2, Play, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/common/copy-button";
import { DialectSelect } from "@/components/common/dialect-select";
import { MessageList } from "@/components/common/messages";
import { ResultsView } from "@/components/common/results-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getDialect } from "@/config/dialects";
import { SqlEditor } from "@/features/editor/sql-editor";
import { openInEditor } from "@/features/editor/tabs-repository";
import { useRunSql } from "@/features/playground/use-run-sql";
import { usePreferences } from "@/hooks/use-preferences";
import { createId } from "@/lib/db";
import { errorMessage } from "@/lib/utils";
import type { DialectId } from "@/types/sql";
import {
  AGGREGATES,
  JOIN_TYPES,
  buildSelectQuery,
  createInitialState,
  type Aggregate,
  type JoinClause,
  type QueryBuilderState,
} from "./build-query";
import { ConditionGroupEditor } from "./condition-editor";
import { useSchemaSources, type SourceTable } from "./use-schema-sources";

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">{title}</CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
      </CardHeader>
      <CardContent className="px-4">{children}</CardContent>
    </Card>
  );
}

function TablePicker({
  tables,
  value,
  onChange,
  label,
}: {
  tables: SourceTable[];
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger size="sm" className="w-48" aria-label={label}>
        <SelectValue placeholder="Choose table" />
      </SelectTrigger>
      <SelectContent>
        {tables.map((t) => (
          <SelectItem key={t.name} value={t.name}>
            {t.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function QueryBuilderWorkspace() {
  const router = useRouter();
  const [prefs] = usePreferences();
  const { sources, loading } = useSchemaSources();
  const [sourceId, setSourceId] = useState("playground");
  const [dialect, setDialect] = useState<DialectId>(prefs.defaultDialect);
  const [state, setState] = useState<QueryBuilderState>(() => createInitialState("orders"));
  const [mode, setMode] = useState("visual");
  const [sqlDraft, setSqlDraft] = useState("");
  const runner = useRunSql("playground");

  const source = sources.find((s) => s.id === sourceId) ?? sources[0];
  const tables = source.tables;
  const patch = (p: Partial<QueryBuilderState>) => setState((s) => ({ ...s, ...p }));

  // Columns available from the base table and joined tables. With joins, columns are qualified.
  const available = useMemo(() => {
    const qualified = state.joins.length > 0;
    const refs: { table: string; column: string; ref: string }[] = [];
    const add = (tableName: string, alias: string) => {
      const t = tables.find((x) => x.name === tableName);
      if (!t) return;
      const prefix = alias.trim() || tableName;
      for (const c of t.columns)
        refs.push({
          table: qualified ? prefix : "",
          column: c.name,
          ref: qualified ? `${prefix}.${c.name}` : c.name,
        });
    };
    add(state.table, state.alias);
    state.joins.forEach((j) => add(j.table, j.alias));
    return refs;
  }, [tables, state.table, state.alias, state.joins]);

  const refs = available.map((a) => a.ref);
  const havingRefs = [
    "COUNT(*)",
    ...refs.flatMap((r) => [`SUM(${r})`, `AVG(${r})`, `MIN(${r})`, `MAX(${r})`, `COUNT(${r})`]),
    ...refs,
  ];
  const result = useMemo(() => buildSelectQuery(state, dialect), [state, dialect]);
  const isSelected = (ref: string) =>
    state.columns.some((c) => (c.table ? `${c.table}.${c.column}` : c.column) === ref);

  const toggleColumn = (a: { table: string; column: string; ref: string }) => {
    if (isSelected(a.ref))
      patch({
        columns: state.columns.filter(
          (c) => (c.table ? `${c.table}.${c.column}` : c.column) !== a.ref,
        ),
      });
    else
      patch({
        columns: [
          ...state.columns,
          { id: createId(), table: a.table, column: a.column, aggregate: "", alias: "" },
        ],
      });
  };

  const updateJoin = (id: string, changes: Partial<JoinClause>) =>
    patch({ joins: state.joins.map((j) => (j.id === id ? { ...j, ...changes } : j)) });

  const changeBaseTable = (table: string) =>
    setState({ ...createInitialState(table), quoteMode: state.quoteMode });

  const openEditor = async (sql: string) => {
    try {
      await openInEditor({ title: `Query: ${state.table}`, sql, dialect });
      router.push("/editor");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="qb-source">Schema source</Label>
          <Select
            value={source.id}
            onValueChange={(id) => {
              setSourceId(id);
              const first = sources.find((s) => s.id === id)?.tables[0]?.name ?? "";
              setState(createInitialState(first));
            }}
          >
            <SelectTrigger id="qb-source" size="sm" className="w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sources.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="qb-dialect">Generate for</Label>
          <DialectSelect id="qb-dialect" value={dialect} onChange={setDialect} />
        </div>
        <Label className="font-normal">
          <Switch
            checked={state.quoteMode === "always"}
            onCheckedChange={(v) => patch({ quoteMode: v ? "always" : "auto" })}
          />
          Always quote identifiers
        </Label>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => setState(createInitialState(tables[0]?.name ?? ""))}
        >
          <RotateCcw /> Reset
        </Button>
      </div>

      <Tabs
        value={mode}
        onValueChange={(m) => {
          if (m === "sql") setSqlDraft(result.sql);
          setMode(m);
        }}
      >
        <TabsList>
          <TabsTrigger value="visual">Visual builder</TabsTrigger>
          <TabsTrigger value="sql">SQL editor</TabsTrigger>
        </TabsList>

        <TabsContent value="visual" className="mt-2">
          <div className="grid gap-4 xl:grid-cols-[1fr_420px]">
            <div className="flex min-w-0 flex-col gap-4">
              {loading && tables.length === 0 ? (
                <p className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
                  <Loader2 className="size-4 animate-spin" /> Loading tables…
                </p>
              ) : tables.length === 0 ? (
                <MessageList
                  warnings={[
                    "This schema source has no tables. Add tables in the Schema Designer or reset the playground database.",
                  ]}
                />
              ) : null}

              <Section title="Table" description="The table in the FROM clause.">
                <div className="flex flex-wrap items-center gap-2">
                  <TablePicker
                    label="Base table"
                    tables={tables}
                    value={state.table}
                    onChange={changeBaseTable}
                  />
                  <Input
                    className="h-8 w-32"
                    placeholder="alias"
                    aria-label="Table alias"
                    value={state.alias}
                    onChange={(e) => patch({ alias: e.target.value })}
                  />
                  <Label className="font-normal">
                    <Checkbox
                      checked={state.distinct}
                      onCheckedChange={(v) => patch({ distinct: v === true })}
                    />{" "}
                    DISTINCT
                  </Label>
                </div>
              </Section>

              <Section
                title="Joins"
                description={`INNER, LEFT, RIGHT, FULL OUTER and CROSS joins. ${getDialect(dialect).features.fullOuterJoin ? "" : `${getDialect(dialect).label} has no FULL OUTER JOIN.`}`}
              >
                <div className="flex flex-col gap-3">
                  {state.joins.map((join) => (
                    <div key={join.id} className="flex flex-col gap-2 rounded-md border p-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Select
                          value={join.type}
                          onValueChange={(type) =>
                            updateJoin(join.id, { type: type as JoinClause["type"] })
                          }
                        >
                          <SelectTrigger size="sm" className="w-36" aria-label="Join type">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {JOIN_TYPES.map((t) => (
                              <SelectItem key={t} value={t}>
                                {t} JOIN
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <TablePicker
                          label="Join table"
                          tables={tables}
                          value={join.table}
                          onChange={(table) => updateJoin(join.id, { table })}
                        />
                        <Input
                          className="h-8 w-28"
                          placeholder="alias"
                          aria-label="Join alias"
                          value={join.alias}
                          onChange={(e) => updateJoin(join.id, { alias: e.target.value })}
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Remove join"
                          onClick={() =>
                            patch({ joins: state.joins.filter((j) => j.id !== join.id) })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                      {join.type !== "CROSS" &&
                        join.on.map((on) => (
                          <div
                            key={on.id}
                            className="flex flex-wrap items-center gap-2 pl-2 text-xs"
                          >
                            <span className="text-muted-foreground">ON</span>
                            {(["left", "right"] as const).map((side, i) => (
                              <span key={side} className="contents">
                                {i === 1 && (
                                  <Select
                                    value={on.operator}
                                    onValueChange={(operator) =>
                                      updateJoin(join.id, {
                                        on: join.on.map((o) =>
                                          o.id === on.id
                                            ? { ...o, operator: operator as typeof on.operator }
                                            : o,
                                        ),
                                      })
                                    }
                                  >
                                    <SelectTrigger
                                      size="sm"
                                      className="w-16"
                                      aria-label="Join operator"
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {(["=", "<>", "<", "<=", ">", ">="] as const).map((op) => (
                                        <SelectItem key={op} value={op}>
                                          {op}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                )}
                                <Select
                                  value={on[side] || undefined}
                                  onValueChange={(v) =>
                                    updateJoin(join.id, {
                                      on: join.on.map((o) =>
                                        o.id === on.id ? { ...o, [side]: v } : o,
                                      ),
                                    })
                                  }
                                >
                                  <SelectTrigger
                                    size="sm"
                                    className="w-48"
                                    aria-label={side === "left" ? "Left column" : "Right column"}
                                  >
                                    <SelectValue placeholder="column" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {refs.map((r) => (
                                      <SelectItem key={r} value={r}>
                                        {r}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </span>
                            ))}
                          </div>
                        ))}
                      {join.type !== "CROSS" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 w-fit text-xs"
                          onClick={() =>
                            updateJoin(join.id, {
                              on: [
                                ...join.on,
                                { id: createId(), left: "", operator: "=", right: "" },
                              ],
                            })
                          }
                        >
                          <Plus className="size-3" /> ON condition
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-fit"
                    disabled={!state.table}
                    onClick={() =>
                      patch({
                        joins: [
                          ...state.joins,
                          {
                            id: createId(),
                            type: "INNER",
                            table: "",
                            alias: "",
                            on: [{ id: createId(), left: "", operator: "=", right: "" }],
                          },
                        ],
                      })
                    }
                  >
                    <Plus /> Add join
                  </Button>
                </div>
              </Section>

              <Section
                title="Columns"
                description="Pick columns; leave empty for SELECT *. Add aggregates and aliases below."
              >
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {available.map((a) => (
                    <Label key={a.ref} className="font-mono text-xs font-normal">
                      <Checkbox
                        checked={isSelected(a.ref)}
                        onCheckedChange={() => toggleColumn(a)}
                        aria-label={`Select column ${a.ref}`}
                      />
                      {a.ref}
                    </Label>
                  ))}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 text-xs"
                    onClick={() =>
                      patch({
                        columns: [
                          ...state.columns,
                          {
                            id: createId(),
                            table: "",
                            column: "*",
                            aggregate: "COUNT",
                            alias: "row_count",
                          },
                        ],
                      })
                    }
                  >
                    <Plus className="size-3" /> COUNT(*)
                  </Button>
                </div>
                {state.columns.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-1.5" aria-label="Selected columns">
                    {state.columns.map((c, index) => (
                      <li key={c.id} className="flex flex-wrap items-center gap-2 text-xs">
                        <code className="bg-muted w-44 truncate rounded px-1.5 py-1">
                          {c.table ? `${c.table}.${c.column}` : c.column}
                        </code>
                        <Select
                          value={c.aggregate || "none"}
                          onValueChange={(v) =>
                            patch({
                              columns: state.columns.map((x) =>
                                x.id === c.id
                                  ? { ...x, aggregate: (v === "none" ? "" : v) as Aggregate }
                                  : x,
                              ),
                            })
                          }
                        >
                          <SelectTrigger size="sm" className="w-28" aria-label="Aggregate function">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {AGGREGATES.map((a) => (
                              <SelectItem key={a || "none"} value={a || "none"}>
                                {a || "No aggregate"}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input
                          className="h-8 w-32"
                          placeholder="alias"
                          aria-label="Column alias"
                          value={c.alias}
                          onChange={(e) =>
                            patch({
                              columns: state.columns.map((x) =>
                                x.id === c.id ? { ...x, alias: e.target.value } : x,
                              ),
                            })
                          }
                        />
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Move up"
                          disabled={index === 0}
                          onClick={() => {
                            const next = [...state.columns];
                            [next[index - 1], next[index]] = [next[index], next[index - 1]];
                            patch({ columns: next });
                          }}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Move down"
                          disabled={index === state.columns.length - 1}
                          onClick={() => {
                            const next = [...state.columns];
                            [next[index + 1], next[index]] = [next[index], next[index + 1]];
                            patch({ columns: next });
                          }}
                        >
                          <ArrowDown />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Remove column"
                          onClick={() =>
                            patch({ columns: state.columns.filter((x) => x.id !== c.id) })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section
                title="WHERE"
                description="Filter rows. Values are typed automatically: numbers, NULL, TRUE/FALSE, otherwise text."
              >
                <ConditionGroupEditor
                  group={state.where}
                  columns={refs}
                  onChange={(where) => patch({ where })}
                />
              </Section>

              <Section title="GROUP BY and HAVING">
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {refs.map((r) => (
                    <Label key={r} className="font-mono text-xs font-normal">
                      <Checkbox
                        checked={state.groupBy.includes(r)}
                        onCheckedChange={(v) =>
                          patch({
                            groupBy:
                              v === true
                                ? [...state.groupBy, r]
                                : state.groupBy.filter((g) => g !== r),
                          })
                        }
                        aria-label={`Group by ${r}`}
                      />
                      {r}
                    </Label>
                  ))}
                </div>
                <div className="mt-3">
                  <p className="mb-1.5 text-xs font-medium">HAVING</p>
                  <ConditionGroupEditor
                    group={state.having}
                    columns={havingRefs}
                    onChange={(having) => patch({ having })}
                  />
                </div>
              </Section>

              <Section
                title="ORDER BY, LIMIT and OFFSET"
                description={`Pagination for ${getDialect(dialect).label}: ${getDialect(dialect).pagination === "offset-fetch" ? "OFFSET … FETCH (or TOP)" : "LIMIT … OFFSET"}.`}
              >
                <div className="flex flex-col gap-2">
                  {state.orderBy.map((o) => (
                    <div key={o.id} className="flex items-center gap-2">
                      <Select
                        value={o.column || undefined}
                        onValueChange={(column) =>
                          patch({
                            orderBy: state.orderBy.map((x) =>
                              x.id === o.id ? { ...x, column } : x,
                            ),
                          })
                        }
                      >
                        <SelectTrigger size="sm" className="w-52" aria-label="Order by column">
                          <SelectValue placeholder="column" />
                        </SelectTrigger>
                        <SelectContent>
                          {[
                            ...refs,
                            ...state.columns.filter((c) => c.alias).map((c) => c.alias),
                          ].map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        value={o.direction}
                        onValueChange={(d) =>
                          patch({
                            orderBy: state.orderBy.map((x) =>
                              x.id === o.id ? { ...x, direction: d as "ASC" | "DESC" } : x,
                            ),
                          })
                        }
                      >
                        <SelectTrigger size="sm" className="w-24" aria-label="Sort direction">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ASC">ASC</SelectItem>
                          <SelectItem value="DESC">DESC</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove sort"
                        onClick={() =>
                          patch({ orderBy: state.orderBy.filter((x) => x.id !== o.id) })
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-fit"
                    onClick={() =>
                      patch({
                        orderBy: [
                          ...state.orderBy,
                          { id: createId(), column: refs[0] ?? "", direction: "ASC" },
                        ],
                      })
                    }
                  >
                    <Plus /> Add sort
                  </Button>
                  <div className="flex flex-wrap gap-3">
                    <div className="grid gap-1">
                      <Label htmlFor="qb-limit" className="text-xs">
                        LIMIT
                      </Label>
                      <Input
                        id="qb-limit"
                        className="h-8 w-28"
                        type="number"
                        min={0}
                        value={state.limit ?? ""}
                        onChange={(e) =>
                          patch({ limit: e.target.value === "" ? null : Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="grid gap-1">
                      <Label htmlFor="qb-offset" className="text-xs">
                        OFFSET
                      </Label>
                      <Input
                        id="qb-offset"
                        className="h-8 w-28"
                        type="number"
                        min={0}
                        value={state.offset ?? ""}
                        onChange={(e) =>
                          patch({ offset: e.target.value === "" ? null : Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>
                </div>
              </Section>
            </div>

            <aside
              className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-4 xl:self-start"
              aria-label="Generated SQL"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium">Generated SQL</h2>
                <Badge variant="outline">{getDialect(dialect).label}</Badge>
              </div>
              <div className="h-72 overflow-hidden rounded-lg border">
                <SqlEditor
                  path="query-builder-output.sql"
                  value={result.sql}
                  dialect={dialect}
                  readOnly
                  minimal
                  ariaLabel="Generated SQL query"
                />
              </div>
              <MessageList errors={result.errors} warnings={result.warnings} />
              <div className="flex flex-wrap gap-2">
                <CopyButton text={result.sql} label="Copy SQL" />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!result.sql}
                  onClick={() => openEditor(result.sql)}
                >
                  <Code2 /> Open in Editor
                </Button>
                <Button
                  size="sm"
                  disabled={!result.sql || !source.runnable}
                  onClick={() => runner.run(result.sql)}
                  title={
                    source.runnable ? undefined : "Only the playground database can run queries"
                  }
                >
                  <Play /> Run on sample data
                </Button>
              </div>
              {source.runnable && dialect !== "sqlite" && (
                <p className="text-muted-foreground text-xs">
                  Runs on the SQLite playground engine; {getDialect(dialect).label}-only syntax may
                  fail there.
                </p>
              )}
              {(runner.result || runner.running) && (
                <div className="h-72 overflow-hidden rounded-lg border">
                  <ResultsView
                    result={runner.result}
                    running={runner.running}
                    fileBase="query-builder-results"
                  />
                </div>
              )}
            </aside>
          </div>
        </TabsContent>

        <TabsContent value="sql" className="mt-2 flex flex-col gap-3">
          <p className="text-muted-foreground text-sm">
            Edit the generated SQL freely here. Changes in SQL mode are not converted back into the
            visual builder.
          </p>
          <div className="h-96 overflow-hidden rounded-lg border">
            <SqlEditor
              path="query-builder-sql.sql"
              value={sqlDraft}
              onChange={setSqlDraft}
              dialect={dialect}
              onRun={(s) => source.runnable && runner.run(s)}
              ariaLabel="Query builder SQL editor"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={sqlDraft} label="Copy SQL" />
            <Button size="sm" variant="outline" onClick={() => setSqlDraft(result.sql)}>
              <RotateCcw /> Regenerate from builder
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!sqlDraft.trim()}
              onClick={() => openEditor(sqlDraft)}
            >
              <Code2 /> Open in Editor
            </Button>
            <Button
              size="sm"
              disabled={!sqlDraft.trim() || !source.runnable}
              onClick={() => runner.run(sqlDraft)}
            >
              <Play /> Run on sample data
            </Button>
          </div>
          {(runner.result || runner.running) && (
            <div className="h-72 overflow-hidden rounded-lg border">
              <ResultsView
                result={runner.result}
                running={runner.running}
                fileBase="query-builder-results"
              />
            </div>
          )}
        </TabsContent>
      </Tabs>
      {runner.confirmDialog}
    </div>
  );
}
