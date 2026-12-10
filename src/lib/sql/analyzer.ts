import { getDialect } from "@/config/dialects";
import type { DialectId, Severity } from "@/types/sql";
import { offsetToPosition, splitStatements, type SqlStatement, type Token } from "./lexer";
import { parseSql } from "./parser";

export type StatementType =
  | "SELECT"
  | "INSERT"
  | "UPDATE"
  | "DELETE"
  | "MERGE"
  | "CREATE"
  | "ALTER"
  | "DROP"
  | "TRUNCATE"
  | "GRANT"
  | "REVOKE"
  | "TRANSACTION"
  | "OTHER";

export type FindingCode =
  | "select-star"
  | "update-without-where"
  | "delete-without-where"
  | "drop-statement"
  | "truncate-statement"
  | "null-comparison"
  | "leading-wildcard-like"
  | "implicit-cross-join"
  | "not-in-subquery"
  | "union-distinct"
  | "order-by-ordinal"
  | "schema-change";

export interface Finding {
  code: FindingCode;
  severity: Severity | "danger";
  title: string;
  detail: string;
  line: number;
  column: number;
}

export interface ComplexityMetrics {
  joins: number;
  subqueries: number;
  maxNestingDepth: number;
  ctes: number;
  conditions: number;
  aggregates: number;
  windowFunctions: number;
  unions: number;
  /** Heuristic score derived from the counts above. */
  score: number;
  level: "low" | "medium" | "high";
}

export interface StatementAnalysis {
  index: number;
  type: StatementType;
  text: string;
  line: number;
  tables: string[] | null;
  columns: string[] | null;
  parseError: string | null;
  findings: Finding[];
  metrics: ComplexityMetrics;
  destructive: boolean;
}

export interface AnalysisReport {
  dialect: DialectId;
  parserAvailable: boolean;
  statements: StatementAnalysis[];
  totals: Record<"danger" | "warning" | "info", number>;
}

const AGGREGATES = new Set([
  "COUNT",
  "SUM",
  "AVG",
  "MIN",
  "MAX",
  "STRING_AGG",
  "GROUP_CONCAT",
  "ARRAY_AGG",
]);
const TRANSACTION_WORDS = new Set(["BEGIN", "COMMIT", "ROLLBACK", "START", "SAVEPOINT", "RELEASE"]);

function upper(token: Token | undefined): string {
  return token && token.type === "word" ? token.value.toUpperCase() : "";
}

/** Determine the main statement verb, skipping WITH ... AS (...) CTE prefixes. */
export function detectStatementType(tokens: Token[]): StatementType {
  let i = 0;
  if (upper(tokens[0]) === "WITH") {
    // Skip balanced parentheses of each CTE until the main verb.
    let depth = 0;
    for (i = 1; i < tokens.length; i += 1) {
      const t = tokens[i];
      if (t.value === "(") depth += 1;
      else if (t.value === ")") depth -= 1;
      else if (depth === 0 && ["SELECT", "INSERT", "UPDATE", "DELETE", "MERGE"].includes(upper(t)))
        break;
    }
  }
  const verb = upper(tokens[i]);
  switch (verb) {
    case "SELECT":
    case "VALUES":
    case "TABLE":
      return "SELECT";
    case "INSERT":
    case "REPLACE":
      return "INSERT";
    case "UPDATE":
      return "UPDATE";
    case "DELETE":
      return "DELETE";
    case "MERGE":
      return "MERGE";
    case "CREATE":
      return "CREATE";
    case "ALTER":
    case "RENAME":
      return "ALTER";
    case "DROP":
      return "DROP";
    case "TRUNCATE":
      return "TRUNCATE";
    case "GRANT":
      return "GRANT";
    case "REVOKE":
      return "REVOKE";
    default:
      if (TRANSACTION_WORDS.has(verb)) return "TRANSACTION";
      if (tokens[i]?.value === "(") return "SELECT";
      return "OTHER";
  }
}

/** Statements that change or remove data or schema. Used to warn before execution. */
export function isDestructiveType(type: StatementType): boolean {
  return ["INSERT", "UPDATE", "DELETE", "MERGE", "DROP", "TRUNCATE", "ALTER", "CREATE"].includes(
    type,
  );
}

/** Lexer-only, synchronous check used before running SQL in the playground. */
export function findDestructiveStatements(sql: string): { type: StatementType; text: string }[] {
  return splitStatements(sql)
    .map((s) => ({ type: detectStatementType(s.tokens), text: s.text }))
    .filter((s) => ["UPDATE", "DELETE", "DROP", "TRUNCATE", "ALTER", "MERGE"].includes(s.type));
}

/** Depth of the main (depth 0) clause tokens: returns tokens at paren depth 0 with their index. */
function topLevelWords(tokens: Token[]): { word: string; index: number }[] {
  const result: { word: string; index: number }[] = [];
  let depth = 0;
  tokens.forEach((t, index) => {
    if (t.value === "(") depth += 1;
    else if (t.value === ")") depth -= 1;
    else if (depth === 0 && t.type === "word") result.push({ word: t.value.toUpperCase(), index });
  });
  return result;
}

export function computeMetrics(tokens: Token[]): ComplexityMetrics {
  let joins = 0;
  let subqueries = 0;
  let depth = 0;
  let maxNestingDepth = 0;
  let ctes = 0;
  let conditions = 0;
  let aggregates = 0;
  let windowFunctions = 0;
  let unions = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    const word = upper(t);
    if (t.value === "(") {
      depth += 1;
      if (upper(tokens[i + 1]) === "SELECT" || upper(tokens[i + 1]) === "WITH") {
        subqueries += 1;
        maxNestingDepth = Math.max(maxNestingDepth, depth);
      }
    } else if (t.value === ")") {
      depth = Math.max(0, depth - 1);
    }
    if (word === "JOIN") joins += 1;
    if (word === "UNION" || word === "INTERSECT" || word === "EXCEPT") unions += 1;
    if (word === "AND" || word === "OR") {
      // ignore BETWEEN x AND y
      const back = tokens.slice(Math.max(0, i - 4), i).map(upper);
      if (!(word === "AND" && back.includes("BETWEEN"))) conditions += 1;
    }
    if (word === "WHERE" || word === "HAVING" || word === "ON") conditions += 1;
    if (AGGREGATES.has(word) && tokens[i + 1]?.value === "(") aggregates += 1;
    if (word === "OVER" && (tokens[i + 1]?.value === "(" || tokens[i + 1]?.type === "word"))
      windowFunctions += 1;
    if (word === "AS" && tokens[i + 1]?.value === "(" && ctes >= 0) {
      // CTE pattern: name AS ( at depth 0 after WITH
      if (depth === 0 && tokens.slice(0, i).some((x) => upper(x) === "WITH")) ctes += 1;
    }
  }

  const score =
    joins * 2 +
    subqueries * 3 +
    maxNestingDepth * 2 +
    ctes * 2 +
    conditions +
    aggregates +
    windowFunctions * 2 +
    unions * 2;
  const level = score >= 16 ? "high" : score >= 7 ? "medium" : "low";
  return {
    joins,
    subqueries,
    maxNestingDepth,
    ctes,
    conditions,
    aggregates,
    windowFunctions,
    unions,
    score,
    level,
  };
}

function lintStatement(statement: SqlStatement, type: StatementType, sql: string): Finding[] {
  const findings: Finding[] = [];
  const tokens = statement.tokens;
  const pos = (token: Token) => offsetToPosition(sql, token.start);
  const add = (token: Token, f: Omit<Finding, "line" | "column">) =>
    findings.push({ ...f, ...pos(token) });
  const words = topLevelWords(tokens);
  const hasTopLevel = (word: string) => words.some((w) => w.word === word);

  // SELECT * (any depth), but not COUNT(*)
  tokens.forEach((t, i) => {
    if (t.value !== "*") return;
    const prev = tokens[i - 1];
    const next = tokens[i + 1];
    const afterSelect =
      upper(prev) === "SELECT" || upper(prev) === "DISTINCT" || prev?.value === ",";
    const qualified =
      prev?.value === "." && (upper(tokens[i - 3]) === "SELECT" || tokens[i - 3]?.value === ",");
    const endsItem = !next || next.value === "," || upper(next) === "FROM";
    if ((afterSelect || qualified) && endsItem) {
      add(t, {
        code: "select-star",
        severity: "warning",
        title: "SELECT * usage",
        detail:
          "Selecting every column couples the query to the table layout and can read more data than needed. List the columns you use.",
      });
    }
  });

  if (type === "UPDATE" && !hasTopLevel("WHERE")) {
    add(tokens[0], {
      code: "update-without-where",
      severity: "danger",
      title: "UPDATE without WHERE",
      detail: "This UPDATE has no WHERE clause and will modify every row in the table.",
    });
  }
  if (type === "DELETE" && !hasTopLevel("WHERE")) {
    add(tokens[0], {
      code: "delete-without-where",
      severity: "danger",
      title: "DELETE without WHERE",
      detail: "This DELETE has no WHERE clause and will remove every row in the table.",
    });
  }
  if (type === "DROP") {
    add(tokens[0], {
      code: "drop-statement",
      severity: "danger",
      title: "DROP statement",
      detail: "DROP permanently removes the object and its data. Make sure you have a backup.",
    });
  }
  if (type === "TRUNCATE") {
    add(tokens[0], {
      code: "truncate-statement",
      severity: "danger",
      title: "TRUNCATE statement",
      detail:
        "TRUNCATE removes all rows and usually cannot be filtered or (in some engines) rolled back.",
    });
  }
  if (type === "ALTER") {
    add(tokens[0], {
      code: "schema-change",
      severity: "info",
      title: "Schema change",
      detail:
        "ALTER changes table structure. On large tables this can lock the table or rewrite data.",
    });
  }

  tokens.forEach((t, i) => {
    const next = tokens[i + 1];
    if ((t.value === "=" || t.value === "<>" || t.value === "!=") && upper(next) === "NULL") {
      add(t, {
        code: "null-comparison",
        severity: "warning",
        title: `Comparison with NULL using ${t.value}`,
        detail: "Comparing with NULL using =, <> or != is never true. Use IS NULL or IS NOT NULL.",
      });
    }
    if (upper(t) === "LIKE" && next?.type === "string" && /^[EN]?'%/i.test(next.value)) {
      add(t, {
        code: "leading-wildcard-like",
        severity: "info",
        title: "LIKE pattern starts with a wildcard",
        detail:
          "A leading % usually prevents the database from using a B-tree index on the column.",
      });
    }
    if (
      upper(t) === "NOT" &&
      upper(next) === "IN" &&
      tokens[i + 2]?.value === "(" &&
      upper(tokens[i + 3]) === "SELECT"
    ) {
      add(t, {
        code: "not-in-subquery",
        severity: "info",
        title: "NOT IN with a subquery",
        detail:
          "If the subquery returns any NULL, NOT IN matches no rows. NOT EXISTS is usually safer.",
      });
    }
    if (upper(t) === "UNION" && upper(next) !== "ALL") {
      add(t, {
        code: "union-distinct",
        severity: "info",
        title: "UNION removes duplicates",
        detail:
          "UNION sorts or hashes results to remove duplicates. Use UNION ALL if duplicates are impossible or acceptable.",
      });
    }
  });

  // Implicit join: FROM a, b at top level
  const fromIndex = words.find((w) => w.word === "FROM")?.index;
  if (type === "SELECT" && fromIndex !== undefined) {
    let depth = 0;
    for (let i = fromIndex + 1; i < tokens.length; i += 1) {
      const t = tokens[i];
      if (t.value === "(") depth += 1;
      else if (t.value === ")") depth -= 1;
      else if (
        depth === 0 &&
        t.type === "word" &&
        [
          "WHERE",
          "GROUP",
          "ORDER",
          "HAVING",
          "LIMIT",
          "UNION",
          "JOIN",
          "WINDOW",
          "FETCH",
          "OFFSET",
        ].includes(upper(t))
      )
        break;
      else if (depth === 0 && t.value === ",") {
        add(t, {
          code: "implicit-cross-join",
          severity: "info",
          title: "Comma-separated tables in FROM",
          detail:
            "Tables listed with commas form a cross join unless WHERE links them. Explicit JOIN ... ON is clearer.",
        });
        break;
      }
    }
  }

  // ORDER BY 1, 2 ordinals
  words.forEach((w) => {
    if (
      w.word === "ORDER" &&
      upper(tokens[w.index + 1]) === "BY" &&
      tokens[w.index + 2]?.type === "number"
    ) {
      add(tokens[w.index], {
        code: "order-by-ordinal",
        severity: "info",
        title: "ORDER BY column position",
        detail:
          "Ordering by position breaks silently when the select list changes. Order by column names instead.",
      });
    }
  });

  return findings;
}

export async function analyzeSql(sql: string, dialect: DialectId): Promise<AnalysisReport> {
  const statements = splitStatements(sql);
  const parserAvailable = getDialect(dialect).parser !== null;
  const analyses: StatementAnalysis[] = [];

  for (const [index, statement] of statements.entries()) {
    const type = detectStatementType(statement.tokens);
    let tables: string[] | null = null;
    let columns: string[] | null = null;
    let parseError: string | null = null;

    if (parserAvailable) {
      const outcome = await parseSql(statement.text, dialect);
      if (outcome.ok) {
        tables = unique(outcome.tables.map((t) => (t.schema ? `${t.schema}.${t.table}` : t.table)));
        columns = unique(
          outcome.columns.map((c) => (c.table ? `${c.table}.${c.column}` : c.column)),
        );
      } else {
        parseError =
          outcome.message.length > 200 ? `${outcome.message.slice(0, 197)}...` : outcome.message;
      }
    }

    analyses.push({
      index,
      type,
      text: statement.text,
      line: offsetToPosition(sql, statement.start).line,
      tables,
      columns,
      parseError,
      findings: lintStatement(statement, type, sql),
      metrics: computeMetrics(statement.tokens),
      destructive: isDestructiveType(type),
    });
  }

  const totals = { danger: 0, warning: 0, info: 0 };
  for (const a of analyses) {
    for (const f of a.findings) {
      if (f.severity === "danger" || f.severity === "error") totals.danger += 1;
      else if (f.severity === "warning") totals.warning += 1;
      else totals.info += 1;
    }
  }
  return { dialect, parserAvailable, statements: analyses, totals };
}

function unique<T>(values: T[]): T[] {
  return Array.from(new Set(values));
}
