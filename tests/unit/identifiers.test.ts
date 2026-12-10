import { describe, expect, it } from "vitest";
import { quoteIdentifier, toSqlLiteral } from "@/lib/sql/identifiers";

describe("quoteIdentifier", () => {
  it("leaves simple names unquoted in auto mode", () => {
    expect(quoteIdentifier("users", "postgresql")).toBe("users");
  });

  it("quotes reserved words with dialect quote characters", () => {
    expect(quoteIdentifier("order", "postgresql")).toBe('"order"');
    expect(quoteIdentifier("order", "mysql")).toBe("`order`");
    expect(quoteIdentifier("order", "sqlserver")).toBe("[order]");
    expect(quoteIdentifier("order", "sqlite")).toBe('"order"');
  });

  it("quotes mixed case for case-folding dialects", () => {
    expect(quoteIdentifier("UserId", "postgresql")).toBe('"UserId"');
    expect(quoteIdentifier("UserId", "mysql")).toBe("UserId");
  });

  it("handles schema-qualified names and always mode", () => {
    expect(quoteIdentifier("sales.orders", "sqlserver", "always")).toBe("[sales].[orders]");
  });

  it("escapes closing quote characters", () => {
    expect(quoteIdentifier('we"ird', "postgresql")).toBe('"we""ird"');
    expect(quoteIdentifier("we]ird", "sqlserver")).toBe("[we]]ird]");
  });
});

describe("toSqlLiteral", () => {
  it("auto-types numbers, NULL and booleans", () => {
    expect(toSqlLiteral("42", "postgresql")).toBe("42");
    expect(toSqlLiteral("-3.5", "postgresql")).toBe("-3.5");
    expect(toSqlLiteral("null", "postgresql")).toBe("NULL");
    expect(toSqlLiteral("true", "postgresql")).toBe("TRUE");
    expect(toSqlLiteral("true", "sqlserver")).toBe("1");
  });

  it("quotes and escapes text", () => {
    expect(toSqlLiteral("O'Brien", "mysql")).toBe("'O''Brien'");
    expect(toSqlLiteral("'already'", "mysql")).toBe("'already'");
    expect(toSqlLiteral("'bad'quote'", "mysql")).toBe("'''bad''quote'''");
  });

  it("uses N'' for non-ASCII text on SQL Server", () => {
    expect(toSqlLiteral("ភ្នំពេញ", "sqlserver")).toBe("N'ភ្នំពេញ'");
  });
});
