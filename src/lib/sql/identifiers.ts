import { getDialect } from "@/config/dialects";
import type { DialectId } from "@/types/sql";

/** Words that must be quoted when used as identifiers (common subset across dialects). */
export const RESERVED_WORDS = new Set([
  "ADD",
  "ALL",
  "ALTER",
  "AND",
  "ANY",
  "AS",
  "ASC",
  "BETWEEN",
  "BY",
  "CASE",
  "CHECK",
  "COLUMN",
  "CONSTRAINT",
  "CREATE",
  "CROSS",
  "CURRENT_DATE",
  "CURRENT_TIME",
  "CURRENT_TIMESTAMP",
  "DATABASE",
  "DEFAULT",
  "DELETE",
  "DESC",
  "DISTINCT",
  "DROP",
  "ELSE",
  "END",
  "EXCEPT",
  "EXISTS",
  "FALSE",
  "FETCH",
  "FOR",
  "FOREIGN",
  "FROM",
  "FULL",
  "GRANT",
  "GROUP",
  "HAVING",
  "IN",
  "INDEX",
  "INNER",
  "INSERT",
  "INTERSECT",
  "INTO",
  "IS",
  "JOIN",
  "KEY",
  "LEFT",
  "LIKE",
  "LIMIT",
  "NOT",
  "NULL",
  "OFFSET",
  "ON",
  "OR",
  "ORDER",
  "OUTER",
  "PRIMARY",
  "REFERENCES",
  "RIGHT",
  "ROW",
  "ROWS",
  "SELECT",
  "SET",
  "TABLE",
  "THEN",
  "TO",
  "TOP",
  "TRUE",
  "TRUNCATE",
  "UNION",
  "UNIQUE",
  "UPDATE",
  "USER",
  "USING",
  "VALUES",
  "VIEW",
  "WHEN",
  "WHERE",
  "WITH",
]);

const SIMPLE_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

export type QuoteMode = "auto" | "always";

/** True when an identifier can be written without quotes in any supported dialect. */
export function isSimpleIdentifier(name: string): boolean {
  return SIMPLE_IDENTIFIER.test(name) && !RESERVED_WORDS.has(name.toUpperCase());
}

/**
 * Quote a single identifier part using the dialect's quote characters.
 * In "auto" mode, names that are lowercase-safe and not reserved stay unquoted.
 * Mixed-case names are quoted for PostgreSQL/ANSI because unquoted names fold case there.
 */
export function quoteIdentifierPart(
  name: string,
  dialect: DialectId,
  mode: QuoteMode = "auto",
): string {
  const { open, close } = getDialect(dialect).identifierQuote;
  const foldsCase = dialect === "postgresql" || dialect === "ansi";
  const needsQuote =
    mode === "always" || !isSimpleIdentifier(name) || (foldsCase && name !== name.toLowerCase());
  if (!needsQuote) return name;
  const escaped = name.split(close).join(close + close);
  return `${open}${escaped}${close}`;
}

/** Quote a possibly schema-qualified identifier such as `sales.orders`. */
export function quoteIdentifier(
  name: string,
  dialect: DialectId,
  mode: QuoteMode = "auto",
): string {
  if (name === "*") return name;
  return name
    .split(".")
    .map((part) => (part === "*" ? part : quoteIdentifierPart(part.trim(), dialect, mode)))
    .join(".");
}

/** Escape and quote a string literal. */
export function quoteString(value: string, dialect?: DialectId): string {
  const escaped = value.replace(/'/g, "''");
  if (dialect === "sqlserver" && /[^\x00-\x7F]/.test(value)) return `N'${escaped}'`;
  return `'${escaped}'`;
}

export function booleanLiteral(value: boolean, dialect: DialectId): string {
  if (dialect === "sqlserver" || dialect === "sqlite") return value ? "1" : "0";
  return value ? "TRUE" : "FALSE";
}

const NUMBER_LITERAL = /^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/;

/**
 * Convert user input into a SQL literal ("auto" typing):
 *  - numbers stay as numbers
 *  - NULL / TRUE / FALSE become keywords (booleans follow the dialect)
 *  - text already wrapped in single quotes is kept as-is (after validation)
 *  - everything else becomes a quoted string
 */
export function toSqlLiteral(raw: string, dialect: DialectId): string {
  const value = raw.trim();
  if (value === "") return "''";
  if (NUMBER_LITERAL.test(value)) return value;
  const upper = value.toUpperCase();
  if (upper === "NULL") return "NULL";
  if (upper === "TRUE" || upper === "FALSE") return booleanLiteral(upper === "TRUE", dialect);
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    const inner = value.slice(1, -1);
    // Only accept it as a pre-quoted literal if inner quotes are properly doubled.
    if (!inner.replace(/''/g, "").includes("'")) return value;
  }
  return quoteString(value, dialect);
}
