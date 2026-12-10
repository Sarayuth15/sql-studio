import { getDialect } from "@/config/dialects";
import type { Diagnostic, DialectId } from "@/types/sql";
import { offsetToPosition, splitStatements, tokenize } from "./lexer";
import { parseSql } from "./parser";

/**
 * Lexical checks that hold for every dialect: unterminated strings, comments
 * and quoted identifiers, and unbalanced parentheses.
 */
export function lexicalDiagnostics(sql: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const tokens = tokenize(sql);
  const openParens: number[] = [];

  const at = (
    offset: number,
    message: string,
    severity: Diagnostic["severity"] = "error",
    length = 1,
  ) => {
    const start = offsetToPosition(sql, offset);
    const end = offsetToPosition(sql, offset + length);
    diagnostics.push({
      message,
      severity,
      line: start.line,
      column: start.column,
      endLine: end.line,
      endColumn: end.column,
      source: "lexer",
    });
  };

  for (const token of tokens) {
    if (token.unterminated) {
      const kind =
        token.type === "string"
          ? "string literal"
          : token.type === "block-comment"
            ? "block comment"
            : "quoted identifier";
      at(token.start, `Unterminated ${kind}.`, "error", Math.min(token.value.length, 20));
    }
    if (token.type === "punctuation" && token.value === "(") openParens.push(token.start);
    if (token.type === "punctuation" && token.value === ")") {
      if (openParens.length === 0) at(token.start, "Unmatched closing parenthesis.");
      else openParens.pop();
    }
  }
  for (const offset of openParens) at(offset, "Unclosed parenthesis.");
  return diagnostics;
}

export interface ValidationResult {
  diagnostics: Diagnostic[];
  statementCount: number;
  /** Statements the dialect parser accepted. */
  parsedCount: number;
  parserAvailable: boolean;
}

/**
 * Validate SQL in two stages:
 *  1. lexical checks (errors) - reliable for any dialect;
 *  2. a parse attempt per statement with node-sql-parser (warnings) - the parser
 *     covers a subset of each dialect, so a failure is reported as a warning.
 */
export async function validateSql(sql: string, dialect: DialectId): Promise<ValidationResult> {
  const diagnostics = lexicalDiagnostics(sql);
  const statements = splitStatements(sql);
  const parserAvailable = getDialect(dialect).parser !== null;
  let parsedCount = 0;

  // Skip the parser when the text is lexically broken; its errors would only repeat the problem.
  if (parserAvailable && diagnostics.length === 0) {
    for (const statement of statements) {
      const outcome = await parseSql(statement.text, dialect);
      if (outcome.ok) {
        parsedCount += 1;
        continue;
      }
      const base = offsetToPosition(sql, statement.start);
      const line = outcome.line ? base.line + outcome.line - 1 : base.line;
      const column =
        outcome.line === 1 || !outcome.line
          ? base.column + (outcome.column ?? 1) - 1
          : (outcome.column ?? 1);
      diagnostics.push({
        message: `${getDialect(dialect).label} parser could not parse this statement: ${shortenParserMessage(outcome.message)} (The bundled parser supports a subset of the dialect, so valid SQL can still be reported here.)`,
        severity: "warning",
        line,
        column,
        endLine: line,
        endColumn: column + 1,
        source: "parser",
      });
    }
  }

  return { diagnostics, statementCount: statements.length, parsedCount, parserAvailable };
}

function shortenParserMessage(message: string): string {
  // node-sql-parser lists every expected token; keep the "but X found" part readable.
  const found = /but (.+) found\.?$/.exec(message);
  if (found) return `unexpected ${found[1]}.`;
  return message.length > 160 ? `${message.slice(0, 157)}...` : message;
}
