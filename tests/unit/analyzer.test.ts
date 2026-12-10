import { describe, expect, it } from "vitest";
import { analyzeSql, detectStatementType, findDestructiveStatements } from "@/lib/sql/analyzer";
import { splitStatements } from "@/lib/sql/lexer";

const typeOf = (sql: string) => detectStatementType(splitStatements(sql)[0].tokens);

describe("detectStatementType", () => {
  it("identifies common statements", () => {
    expect(typeOf("SELECT 1")).toBe("SELECT");
    expect(typeOf("insert into t values (1)")).toBe("INSERT");
    expect(typeOf("UPDATE t SET a = 1")).toBe("UPDATE");
    expect(typeOf("DELETE FROM t")).toBe("DELETE");
    expect(typeOf("DROP TABLE t")).toBe("DROP");
    expect(typeOf("(SELECT 1) UNION (SELECT 2)")).toBe("SELECT");
  });

  it("looks past CTEs to the main verb", () => {
    expect(typeOf("WITH x AS (SELECT 1) DELETE FROM t WHERE id IN (SELECT * FROM x)")).toBe(
      "DELETE",
    );
  });
});

describe("analyzeSql", () => {
  it("detects SELECT * but not COUNT(*)", async () => {
    const report = await analyzeSql(
      "SELECT * FROM users; SELECT COUNT(*) FROM users; SELECT u.* FROM users u",
      "postgresql",
    );
    const codes = report.statements.map((s) => s.findings.map((f) => f.code));
    expect(codes[0]).toContain("select-star");
    expect(codes[1]).not.toContain("select-star");
    expect(codes[2]).toContain("select-star");
  });

  it("flags UPDATE and DELETE without WHERE as dangerous", async () => {
    const report = await analyzeSql(
      "UPDATE users SET role = 'admin'; DELETE FROM orders; DELETE FROM orders WHERE id = 1;",
      "mysql",
    );
    expect(report.statements[0].findings[0]).toMatchObject({
      code: "update-without-where",
      severity: "danger",
    });
    expect(report.statements[1].findings[0]).toMatchObject({
      code: "delete-without-where",
      severity: "danger",
    });
    expect(report.statements[2].findings).toHaveLength(0);
    expect(report.totals.danger).toBe(2);
  });

  it("does not treat a WHERE inside a subquery as the statement's WHERE", async () => {
    const report = await analyzeSql(
      "UPDATE t SET a = (SELECT max(b) FROM s WHERE s.id = 1)",
      "postgresql",
    );
    expect(report.statements[0].findings.map((f) => f.code)).toContain("update-without-where");
  });

  it("finds risky patterns", async () => {
    const report = await analyzeSql(
      "SELECT a FROM t, s WHERE x = NULL AND name LIKE '%abc' AND id NOT IN (SELECT id FROM u) UNION SELECT a FROM v ORDER BY 1",
      "postgresql",
    );
    const codes = report.statements[0].findings.map((f) => f.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        "implicit-cross-join",
        "null-comparison",
        "leading-wildcard-like",
        "not-in-subquery",
        "union-distinct",
        "order-by-ordinal",
      ]),
    );
  });

  it("extracts tables and columns with the parser", async () => {
    const report = await analyzeSql(
      "SELECT u.name, o.id FROM users u JOIN orders o ON o.user_id = u.id",
      "postgresql",
    );
    expect(report.statements[0].tables).toEqual(["users", "orders"]);
    expect(report.statements[0].columns).toEqual(
      expect.arrayContaining(["users.name", "orders.id", "orders.user_id", "users.id"]),
    );
  });

  it("reports tables as unavailable when the parser cannot read the statement", async () => {
    const report = await analyzeSql("SELEC broken", "postgresql");
    expect(report.statements[0].tables).toBeNull();
    expect(report.statements[0].parseError).toBeTruthy();
  });

  it("computes complexity metrics", async () => {
    const report = await analyzeSql(
      "WITH big AS (SELECT customer_id FROM orders WHERE quantity > 1) SELECT c.name, COUNT(*) FROM customers c JOIN big b ON b.customer_id = c.id LEFT JOIN orders o ON o.customer_id = c.id WHERE c.id IN (SELECT customer_id FROM orders) GROUP BY c.name",
      "postgresql",
    );
    const m = report.statements[0].metrics;
    expect(m.joins).toBe(2);
    expect(m.subqueries).toBe(2);
    expect(m.ctes).toBe(1);
    expect(m.aggregates).toBe(1);
    expect(["medium", "high"]).toContain(m.level);
  });
});

describe("findDestructiveStatements", () => {
  it("lists statements that change data or schema", () => {
    const found = findDestructiveStatements(
      "SELECT 1; DROP TABLE x; delete from y; UPDATE z SET a=1 WHERE b=2",
    );
    expect(found.map((f) => f.type)).toEqual(["DROP", "DELETE", "UPDATE"]);
  });
});
