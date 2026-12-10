export const DIALECT_IDS = ["postgresql", "mysql", "sqlserver", "sqlite", "ansi"] as const;

export type DialectId = (typeof DIALECT_IDS)[number];

export type Severity = "error" | "warning" | "info";

export interface Diagnostic {
  message: string;
  severity: Severity;
  /** 1-based line */
  line: number;
  /** 1-based column */
  column: number;
  endLine?: number;
  endColumn?: number;
  source: "lexer" | "parser" | "analyzer";
}

/** Result returned by every SQL generator. */
export interface GeneratedSql {
  sql: string;
  warnings: string[];
  errors: string[];
}

export interface QueryResultSet {
  columns: string[];
  rows: unknown[][];
}
