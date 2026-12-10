import { describe, expect, it } from "vitest";
import { formatSql, minifySql, SqlFormatError, toLeadingCommas } from "@/lib/sql/formatter";

describe("formatSql", () => {
  it("formats and uppercases keywords", () => {
    const result = formatSql("select id, name from users where id = 1", { dialect: "postgresql" });
    expect(result).toBe("SELECT\n  id,\n  name\nFROM\n  users\nWHERE\n  id = 1");
  });

  it("supports lowercase keywords and 4-space indentation", () => {
    const result = formatSql("SELECT a FROM t", { keywordCase: "lower", tabWidth: 4 });
    expect(result).toBe("select\n    a\nfrom\n    t");
  });

  it("supports tabs", () => {
    expect(formatSql("SELECT a FROM t", { useTabs: true })).toContain("\ta");
  });

  it("places commas at the start of lines when requested", () => {
    const result = formatSql("SELECT a, b, c FROM t", { commaPosition: "leading" });
    expect(result).toBe("SELECT\n  a\n  , b\n  , c\nFROM\n  t");
  });

  it("keeps blank lines between statements as configured", () => {
    const result = formatSql("SELECT 1; SELECT 2;", { linesBetweenQueries: 2 });
    expect(result).toBe("SELECT\n  1;\n\n\nSELECT\n  2;");
  });

  it("puts AND after the line break by default and before it on request", () => {
    const sql = "SELECT a FROM t WHERE x = 1 AND y = 2";
    expect(formatSql(sql)).toContain("\n  AND y = 2");
    expect(formatSql(sql, { logicalOperatorNewline: "after" })).toContain("x = 1 AND\n");
  });

  it("formats dialect-specific syntax", () => {
    expect(formatSql("select top 5 * from [orders]", { dialect: "sqlserver" })).toContain("TOP 5");
    expect(formatSql("select * from `orders` limit 5", { dialect: "mysql" })).toContain("`orders`");
  });

  it("throws SqlFormatError on unparseable input", () => {
    expect(() => formatSql("SELECT (", { dialect: "postgresql" })).toThrow(SqlFormatError);
  });

  it("returns empty string for blank input", () => {
    expect(formatSql("   ")).toBe("");
  });
});

describe("toLeadingCommas", () => {
  it("does not move commas inside strings or comments", () => {
    expect(toLeadingCommas("SELECT 'a,\nb' -- x,\nFROM t")).toBe("SELECT 'a,\nb' -- x,\nFROM t");
  });
});

describe("minifySql", () => {
  it("removes comments and collapses whitespace", () => {
    expect(minifySql("SELECT  a ,\n  b -- comment\nFROM   t /* x */ WHERE a = 'x  y';")).toBe(
      "SELECT a,b FROM t WHERE a = 'x  y';",
    );
  });

  it("keeps statements separated", () => {
    expect(minifySql("SELECT 1;\n\nSELECT 2;")).toBe("SELECT 1; SELECT 2;");
  });

  it("keeps words apart when a comment separated them", () => {
    expect(minifySql("SELECT/*x*/a FROM t")).toBe("SELECT a FROM t");
  });
});
