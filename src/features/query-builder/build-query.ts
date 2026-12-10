import { getDialect } from "@/config/dialects";
import { renderConditionGroup, type ConditionGroup } from "@/lib/sql/conditions";
import { quoteIdentifier, type QuoteMode } from "@/lib/sql/identifiers";
import type { DialectId, GeneratedSql } from "@/types/sql";

export const JOIN_TYPES = ["INNER", "LEFT", "RIGHT", "FULL OUTER", "CROSS"] as const;
export type JoinType = (typeof JOIN_TYPES)[number];

export const AGGREGATES = ["", "COUNT", "SUM", "AVG", "MIN", "MAX"] as const;
export type Aggregate = (typeof AGGREGATES)[number];

export interface SelectedColumn {
  id: string;
  /** table name or alias, may be empty */
  table: string;
  /** column name or "*" */
  column: string;
  aggregate: Aggregate;
  alias: string;
}

export interface JoinOn {
  id: string;
  left: string;
  operator: "=" | "<>" | "<" | "<=" | ">" | ">=";
  right: string;
}

export interface JoinClause {
  id: string;
  type: JoinType;
  table: string;
  alias: string;
  on: JoinOn[];
}

export interface OrderByItem {
  id: string;
  column: string;
  direction: "ASC" | "DESC";
}

export interface QueryBuilderState {
  table: string;
  alias: string;
  distinct: boolean;
  columns: SelectedColumn[];
  joins: JoinClause[];
  where: ConditionGroup;
  groupBy: string[];
  having: ConditionGroup;
  orderBy: OrderByItem[];
  limit: number | null;
  offset: number | null;
  quoteMode: QuoteMode;
}

export function emptyGroup(id = "root"): ConditionGroup {
  return { kind: "group", id, combinator: "AND", items: [] };
}

export function createInitialState(table = ""): QueryBuilderState {
  return {
    table,
    alias: "",
    distinct: false,
    columns: [],
    joins: [],
    where: emptyGroup("where"),
    groupBy: [],
    having: emptyGroup("having"),
    orderBy: [],
    limit: null,
    offset: null,
    quoteMode: "auto",
  };
}

function renderColumn(c: SelectedColumn, dialect: DialectId, quoteMode: QuoteMode): string {
  const ref =
    c.column === "*"
      ? c.table
        ? `${quoteIdentifier(c.table, dialect, quoteMode)}.*`
        : "*"
      : quoteIdentifier(c.table ? `${c.table}.${c.column}` : c.column, dialect, quoteMode);
  const expr = c.aggregate
    ? `${c.aggregate}(${c.aggregate === "COUNT" && c.column === "*" ? "*" : ref})`
    : ref;
  return c.alias.trim()
    ? `${expr} AS ${quoteIdentifier(c.alias.trim(), dialect, quoteMode)}`
    : expr;
}

/**
 * Build a SELECT statement from the visual builder state.
 * Dialect differences handled here: identifier quoting, pagination syntax
 * (LIMIT/OFFSET, OFFSET/FETCH, TOP) and join support warnings.
 */
export function buildSelectQuery(state: QueryBuilderState, dialect: DialectId): GeneratedSql {
  const warnings: string[] = [];
  const errors: string[] = [];
  const d = getDialect(dialect);
  const q = (name: string) => quoteIdentifier(name, dialect, state.quoteMode);

  if (!state.table.trim()) {
    errors.push("Choose a table to select from.");
    return { sql: "", warnings, errors };
  }

  const columns = state.columns.filter((c) => c.column.trim() !== "");
  const selectList = columns.length
    ? columns.map((c) => renderColumn(c, dialect, state.quoteMode))
    : ["*"];
  if (!columns.length)
    warnings.push(
      "No columns selected: the query uses SELECT *. Pick columns to select only what you need.",
    );

  const limit = state.limit ?? null;
  const offset = state.offset ?? null;
  if (limit !== null && (!Number.isInteger(limit) || limit < 0))
    errors.push("LIMIT must be a whole number of 0 or more.");
  if (offset !== null && (!Number.isInteger(offset) || offset < 0))
    errors.push("OFFSET must be a whole number of 0 or more.");

  const useTop =
    dialect === "sqlserver" && limit !== null && offset === null && state.orderBy.length === 0;
  const head = `SELECT ${state.distinct ? "DISTINCT " : ""}${useTop ? `TOP (${limit}) ` : ""}`;
  const lines: string[] = [head + selectList.join(", ")];
  lines.push(`FROM ${q(state.table)}${state.alias.trim() ? ` AS ${q(state.alias.trim())}` : ""}`);

  for (const join of state.joins) {
    if (!join.table.trim()) continue;
    if (join.type === "FULL OUTER" && !d.features.fullOuterJoin) {
      warnings.push(
        `${d.label} does not support FULL OUTER JOIN. The generated query will fail there; emulate it with LEFT JOIN ... UNION ... RIGHT JOIN.`,
      );
    }
    if (join.type === "RIGHT" && dialect === "sqlite") {
      warnings.push("RIGHT JOIN requires SQLite 3.39 or newer.");
    }
    if (join.type === "FULL OUTER" && dialect === "sqlite") {
      warnings.push("FULL OUTER JOIN requires SQLite 3.39 or newer.");
    }
    const target = `${q(join.table)}${join.alias.trim() ? ` AS ${q(join.alias.trim())}` : ""}`;
    if (join.type === "CROSS") {
      if (join.on.some((o) => o.left || o.right))
        warnings.push("CROSS JOIN ignores ON conditions; they were left out.");
      lines.push(`CROSS JOIN ${target}`);
      continue;
    }
    const on = join.on
      .filter((o) => o.left.trim() && o.right.trim())
      .map((o) => `${q(o.left)} ${o.operator} ${q(o.right)}`);
    if (on.length === 0) {
      errors.push(`${join.type} JOIN ${join.table} needs at least one ON condition.`);
      continue;
    }
    lines.push(`${join.type} JOIN ${target} ON ${on.join(" AND ")}`);
  }

  const where = renderConditionGroup(state.where, dialect, state.quoteMode);
  if (where) lines.push(`WHERE ${where}`);

  const groupBy = state.groupBy.filter((g) => g.trim());
  if (groupBy.length) lines.push(`GROUP BY ${groupBy.map(q).join(", ")}`);

  const having = renderConditionGroup(state.having, dialect, state.quoteMode);
  if (having) {
    if (!groupBy.length && !columns.some((c) => c.aggregate))
      warnings.push("HAVING is normally used with GROUP BY or aggregate functions.");
    lines.push(`HAVING ${having}`);
  }

  if (groupBy.length) {
    const ungrouped = columns.filter(
      (c) =>
        !c.aggregate &&
        c.column !== "*" &&
        !groupBy.includes(c.table ? `${c.table}.${c.column}` : c.column) &&
        !groupBy.includes(c.column),
    );
    if (ungrouped.length) {
      warnings.push(
        `Columns not in GROUP BY and not aggregated: ${ungrouped.map((c) => (c.table ? `${c.table}.${c.column}` : c.column)).join(", ")}. Most databases reject this.`,
      );
    }
  }

  const orderBy = state.orderBy
    .filter((o) => o.column.trim())
    .map((o) => `${q(o.column)} ${o.direction}`);
  if (orderBy.length) lines.push(`ORDER BY ${orderBy.join(", ")}`);

  if ((limit !== null || offset !== null) && !useTop) {
    if (d.pagination === "offset-fetch") {
      if (!orderBy.length) {
        if (dialect === "sqlserver") {
          warnings.push(
            "SQL Server requires ORDER BY for OFFSET/FETCH. ORDER BY (SELECT NULL) was added, so the row order is not guaranteed. Add an ORDER BY column for stable pages.",
          );
          lines.push("ORDER BY (SELECT NULL)");
        } else {
          warnings.push(
            "Without ORDER BY, the rows returned by OFFSET/FETCH are not guaranteed to be stable.",
          );
        }
      }
      lines.push(`OFFSET ${offset ?? 0} ROWS`);
      if (limit !== null) lines.push(`FETCH ${offset ? "NEXT" : "FIRST"} ${limit} ROWS ONLY`);
    } else {
      if (limit !== null) lines.push(`LIMIT ${limit}`);
      else if (offset !== null) {
        // These dialects need LIMIT before OFFSET.
        if (dialect === "sqlite") {
          lines.push("LIMIT -1");
          warnings.push("SQLite requires LIMIT before OFFSET; LIMIT -1 (no limit) was added.");
        } else if (dialect === "mysql") {
          lines.push("LIMIT 18446744073709551615");
          warnings.push(
            "MySQL requires LIMIT before OFFSET; the largest possible LIMIT was added.",
          );
        }
      }
      if (offset !== null) lines.push(`OFFSET ${offset}`);
    }
  }

  return {
    sql: errors.length ? "" : `${lines.join("\n")};`,
    warnings: Array.from(new Set(warnings)),
    errors,
  };
}
