import { format } from "sql-formatter";
import { getDialect } from "@/config/dialects";
import type { DialectId } from "@/types/sql";
import { isTrivia, tokenize } from "./lexer";

export type KeywordCase = "preserve" | "upper" | "lower";
export type CommaPosition = "trailing" | "leading";

export interface FormatSqlOptions {
  dialect: DialectId;
  /** Spaces per indentation level (ignored when useTabs is true). */
  tabWidth: number;
  useTabs: boolean;
  keywordCase: KeywordCase;
  /** Blank lines between statements. */
  linesBetweenQueries: number;
  /** Put AND/OR before or after the line break. */
  logicalOperatorNewline: "before" | "after";
  /** Max characters for a parenthesised expression to stay on one line. */
  expressionWidth: number;
  commaPosition: CommaPosition;
  denseOperators: boolean;
  newlineBeforeSemicolon: boolean;
}

export const DEFAULT_FORMAT_OPTIONS: FormatSqlOptions = {
  dialect: "postgresql",
  tabWidth: 2,
  useTabs: false,
  keywordCase: "upper",
  linesBetweenQueries: 1,
  logicalOperatorNewline: "before",
  expressionWidth: 50,
  commaPosition: "trailing",
  denseOperators: false,
  newlineBeforeSemicolon: false,
};

export class SqlFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SqlFormatError";
  }
}

/**
 * Format SQL with sql-formatter. sql-formatter covers each dialect's common
 * syntax but not every vendor extension; on failure a SqlFormatError is thrown
 * and the input is left untouched by callers.
 */
export function formatSql(sql: string, options: Partial<FormatSqlOptions> = {}): string {
  const opts = { ...DEFAULT_FORMAT_OPTIONS, ...options };
  if (sql.trim() === "") return "";
  let formatted: string;
  try {
    formatted = format(sql, {
      language: getDialect(opts.dialect).formatterLanguage,
      tabWidth: opts.tabWidth,
      useTabs: opts.useTabs,
      keywordCase: opts.keywordCase,
      dataTypeCase: opts.keywordCase,
      functionCase: opts.keywordCase,
      linesBetweenQueries: opts.linesBetweenQueries,
      logicalOperatorNewline: opts.logicalOperatorNewline,
      expressionWidth: opts.expressionWidth,
      denseOperators: opts.denseOperators,
      newlineBeforeSemicolon: opts.newlineBeforeSemicolon,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new SqlFormatError(message);
  }
  return opts.commaPosition === "leading" ? toLeadingCommas(formatted) : formatted;
}

/**
 * Move line-ending commas to the start of the following line:
 *   a,\n  b   ->   a\n  , b
 * Only real comma tokens are moved (never commas inside strings or comments).
 */
export function toLeadingCommas(sql: string): string {
  const tokens = tokenize(sql);
  let output = "";
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const next = tokens[i + 1];
    if (
      token.value === "," &&
      token.type === "punctuation" &&
      next?.type === "whitespace" &&
      next.value.includes("\n")
    ) {
      const lastNewline = next.value.lastIndexOf("\n");
      const indentation = next.value.slice(lastNewline + 1);
      output += next.value.slice(0, lastNewline + 1) + indentation + ", ";
      i += 1; // whitespace consumed
      continue;
    }
    output += token.value;
  }
  return output;
}

/**
 * Minify SQL: remove comments and collapse whitespace outside of strings and
 * quoted identifiers. Statements stay separated by "; ".
 */
export function minifySql(sql: string, options: { keepComments?: boolean } = {}): string {
  const tokens = tokenize(sql);
  const parts: string[] = [];
  let pendingSpace = false;

  const needsSpace = (prev: string | undefined, next: string) => {
    if (!prev) return false;
    const last = prev[prev.length - 1];
    const first = next[0];
    if ("(,;".includes(last) || ")".includes(first) || ",;".includes(first)) return false;
    if (last === "(") return false;
    return true;
  };

  for (const token of tokens) {
    if (token.type === "whitespace") {
      pendingSpace = true;
      continue;
    }
    if (token.type === "line-comment" || token.type === "block-comment") {
      if (options.keepComments && token.type === "block-comment") {
        parts.push(token.value);
      }
      pendingSpace = true;
      continue;
    }
    const prev = parts[parts.length - 1];
    if (pendingSpace && needsSpace(prev, token.value)) parts.push(" ");
    else if (prev === ";" && token.type !== "semicolon") parts.push(" ");
    parts.push(token.value);
    pendingSpace = false;
  }
  return parts.join("").trim();
}

/** Count meaningful (non-trivia) tokens; handy for status displays. */
export function countTokens(sql: string): number {
  return tokenize(sql).filter((t) => !isTrivia(t)).length;
}
