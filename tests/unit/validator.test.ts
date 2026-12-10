import { describe, expect, it } from "vitest";
import { lexicalDiagnostics, validateSql } from "@/lib/sql/validator";

describe("lexicalDiagnostics", () => {
  it("reports unterminated strings with position", () => {
    const [d] = lexicalDiagnostics("SELECT 1;\nSELECT 'abc");
    expect(d.severity).toBe("error");
    expect(d.message).toMatch(/Unterminated string/);
    expect(d.line).toBe(2);
    expect(d.column).toBe(8);
  });

  it("reports unbalanced parentheses", () => {
    expect(lexicalDiagnostics("SELECT (1 + 2").map((d) => d.message)).toEqual([
      "Unclosed parenthesis.",
    ]);
    expect(lexicalDiagnostics("SELECT 1)").map((d) => d.message)).toEqual([
      "Unmatched closing parenthesis.",
    ]);
  });

  it("ignores parentheses inside strings", () => {
    expect(lexicalDiagnostics("SELECT '(' AS x")).toEqual([]);
  });
});

describe("validateSql", () => {
  it("accepts valid SQL for each parser-backed dialect", async () => {
    for (const dialect of ["postgresql", "mysql", "sqlserver", "sqlite"] as const) {
      const result = await validateSql("SELECT id, name FROM users WHERE id = 1;", dialect);
      expect(result.diagnostics, dialect).toEqual([]);
      expect(result.parsedCount).toBe(1);
    }
  });

  it("reports parser failures as warnings with the statement line", async () => {
    const result = await validateSql("SELECT 1;\nSELEC name FRM users;", "postgresql");
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].severity).toBe("warning");
    expect(result.diagnostics[0].source).toBe("parser");
    expect(result.diagnostics[0].line).toBe(2);
  });

  it("does not claim parser validation for standard SQL", async () => {
    const result = await validateSql("SELECT 1", "ansi");
    expect(result.parserAvailable).toBe(false);
    expect(result.diagnostics).toEqual([]);
  });

  it("checks dialect-specific syntax", async () => {
    expect((await validateSql("SELECT TOP 5 * FROM [orders]", "sqlserver")).diagnostics).toEqual(
      [],
    );
    expect((await validateSql("SELECT * FROM `orders` LIMIT 5", "mysql")).diagnostics).toEqual([]);
  });
});
