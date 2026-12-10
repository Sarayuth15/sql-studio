import type { DialectId } from "@/types/sql";
import { quoteIdentifier, toSqlLiteral, type QuoteMode } from "./identifiers";

export const CONDITION_OPERATORS = [
  "=",
  "<>",
  "<",
  "<=",
  ">",
  ">=",
  "LIKE",
  "NOT LIKE",
  "IN",
  "NOT IN",
  "BETWEEN",
  "IS NULL",
  "IS NOT NULL",
] as const;

export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export const NO_VALUE_OPERATORS: ReadonlySet<ConditionOperator> = new Set([
  "IS NULL",
  "IS NOT NULL",
]);

export interface Condition {
  kind: "condition";
  id: string;
  column: string;
  operator: ConditionOperator;
  value: string;
  /** Upper bound for BETWEEN */
  value2?: string;
  /** Treat `value` as a column reference instead of a literal. */
  valueIsColumn?: boolean;
}

export interface ConditionGroup {
  kind: "group";
  id: string;
  combinator: "AND" | "OR";
  items: Array<Condition | ConditionGroup>;
}

/** Split a comma separated list while respecting single-quoted values. */
export function parseValueList(input: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuote = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "'") {
      if (inQuote && input[i + 1] === "'") {
        current += "''";
        i += 1;
        continue;
      }
      inQuote = !inQuote;
      current += ch;
      continue;
    }
    if (ch === "," && !inQuote) {
      values.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim() !== "" || values.length > 0) values.push(current.trim());
  return values;
}

const AGGREGATE_REF =
  /^(COUNT|SUM|AVG|MIN|MAX)\(\s*(\*|[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?)\s*\)$/i;

/** Quote a column reference; aggregate references such as COUNT(*) or SUM(o.total) are rendered as functions. */
export function renderColumnRef(
  ref: string,
  dialect: DialectId,
  quoteMode: QuoteMode = "auto",
): string {
  const match = AGGREGATE_REF.exec(ref.trim());
  if (match) {
    const inner = match[2] === "*" ? "*" : quoteIdentifier(match[2], dialect, quoteMode);
    return `${match[1].toUpperCase()}(${inner})`;
  }
  return quoteIdentifier(ref, dialect, quoteMode);
}

export function renderCondition(
  c: Condition,
  dialect: DialectId,
  quoteMode: QuoteMode = "auto",
): string {
  const column = renderColumnRef(c.column, dialect, quoteMode);
  const literal = (v: string) =>
    c.valueIsColumn ? quoteIdentifier(v.trim(), dialect, quoteMode) : toSqlLiteral(v, dialect);
  switch (c.operator) {
    case "IS NULL":
    case "IS NOT NULL":
      return `${column} ${c.operator}`;
    case "IN":
    case "NOT IN": {
      const items = parseValueList(c.value).map((v) => toSqlLiteral(v, dialect));
      return `${column} ${c.operator} (${items.join(", ")})`;
    }
    case "BETWEEN":
      return `${column} BETWEEN ${literal(c.value)} AND ${literal(c.value2 ?? "")}`;
    default:
      return `${column} ${c.operator} ${literal(c.value)}`;
  }
}

export function isConditionComplete(c: Condition): boolean {
  if (!c.column.trim()) return false;
  if (NO_VALUE_OPERATORS.has(c.operator)) return true;
  if (c.operator === "BETWEEN") return c.value.trim() !== "" && (c.value2 ?? "").trim() !== "";
  if (c.operator === "IN" || c.operator === "NOT IN")
    return parseValueList(c.value).some((v) => v !== "");
  return true;
}

/** Render a group; incomplete conditions are skipped. Returns "" for empty groups. */
export function renderConditionGroup(
  group: ConditionGroup,
  dialect: DialectId,
  quoteMode: QuoteMode = "auto",
  nested = false,
): string {
  const parts = group.items
    .map((item) =>
      item.kind === "group"
        ? renderConditionGroup(item, dialect, quoteMode, true)
        : isConditionComplete(item)
          ? renderCondition(item, dialect, quoteMode)
          : "",
    )
    .filter((p) => p !== "");
  if (parts.length === 0) return "";
  const joined = parts.join(` ${group.combinator} `);
  return nested && parts.length > 1 ? `(${joined})` : joined;
}

export function countConditions(group: ConditionGroup): number {
  return group.items.reduce(
    (n, item) =>
      n + (item.kind === "group" ? countConditions(item) : isConditionComplete(item) ? 1 : 0),
    0,
  );
}
