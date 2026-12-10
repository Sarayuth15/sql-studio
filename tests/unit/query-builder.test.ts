import { describe, expect, it } from "vitest";
import {
  buildSelectQuery,
  createInitialState,
  type QueryBuilderState,
} from "@/features/query-builder/build-query";

function state(patch: Partial<QueryBuilderState>): QueryBuilderState {
  return { ...createInitialState("orders"), ...patch };
}

const cols = (...names: string[]) =>
  names.map((n, i) => ({ id: String(i), table: "", column: n, aggregate: "" as const, alias: "" }));

describe("buildSelectQuery", () => {
  it("requires a table", () => {
    expect(buildSelectQuery(createInitialState(""), "postgresql").errors).toHaveLength(1);
  });

  it("builds a basic select with distinct, where and order", () => {
    const result = buildSelectQuery(
      state({
        distinct: true,
        columns: cols("status", "quantity"),
        where: {
          kind: "group",
          id: "w",
          combinator: "AND",
          items: [
            { kind: "condition", id: "1", column: "status", operator: "=", value: "shipped" },
            {
              kind: "group",
              id: "g",
              combinator: "OR",
              items: [
                { kind: "condition", id: "2", column: "quantity", operator: ">", value: "1" },
                { kind: "condition", id: "3", column: "id", operator: "IN", value: "1, 2, 3" },
              ],
            },
          ],
        },
        orderBy: [{ id: "o", column: "quantity", direction: "DESC" }],
      }),
      "postgresql",
    );
    expect(result.sql).toBe(
      "SELECT DISTINCT status, quantity\nFROM orders\nWHERE status = 'shipped' AND (quantity > 1 OR id IN (1, 2, 3))\nORDER BY quantity DESC;",
    );
  });

  it("supports joins, group by, having and aggregates", () => {
    const result = buildSelectQuery(
      state({
        alias: "o",
        columns: [
          { id: "1", table: "c", column: "name", aggregate: "", alias: "" },
          { id: "2", table: "o", column: "*", aggregate: "COUNT", alias: "order_count" },
        ],
        joins: [
          {
            id: "j",
            type: "INNER",
            table: "customers",
            alias: "c",
            on: [{ id: "x", left: "c.id", operator: "=", right: "o.customer_id" }],
          },
        ],
        groupBy: ["c.name"],
        having: {
          kind: "group",
          id: "h",
          combinator: "AND",
          items: [
            { kind: "condition", id: "1", column: "COUNT_placeholder", operator: ">", value: "1" },
          ],
        },
      }),
      "sqlite",
    );
    expect(result.sql).toContain(
      "SELECT c.name, COUNT(*) AS order_count\nFROM orders AS o\nINNER JOIN customers AS c ON c.id = o.customer_id\nGROUP BY c.name",
    );
    expect(result.errors).toEqual([]);
  });

  it("uses LIMIT/OFFSET for PostgreSQL, MySQL and SQLite", () => {
    for (const dialect of ["postgresql", "mysql", "sqlite"] as const) {
      expect(buildSelectQuery(state({ limit: 10, offset: 20 }), dialect).sql).toContain(
        "LIMIT 10\nOFFSET 20",
      );
    }
  });

  it("uses TOP or OFFSET/FETCH for SQL Server", () => {
    expect(buildSelectQuery(state({ limit: 5 }), "sqlserver").sql).toContain("SELECT TOP (5) *");
    const paged = buildSelectQuery(
      state({ limit: 5, offset: 10, orderBy: [{ id: "o", column: "id", direction: "ASC" }] }),
      "sqlserver",
    );
    expect(paged.sql).toContain("ORDER BY id ASC\nOFFSET 10 ROWS\nFETCH NEXT 5 ROWS ONLY");
  });

  it("warns instead of silently adding ORDER BY for SQL Server paging", () => {
    const result = buildSelectQuery(state({ limit: 5, offset: 10 }), "sqlserver");
    expect(result.sql).toContain("ORDER BY (SELECT NULL)");
    expect(result.warnings.join(" ")).toMatch(/requires ORDER BY/);
  });

  it("uses FETCH FIRST for standard SQL", () => {
    expect(
      buildSelectQuery(
        state({ limit: 3, orderBy: [{ id: "o", column: "id", direction: "ASC" }] }),
        "ansi",
      ).sql,
    ).toContain("OFFSET 0 ROWS\nFETCH FIRST 3 ROWS ONLY");
  });

  it("warns that MySQL has no FULL OUTER JOIN but still shows the requested SQL", () => {
    const result = buildSelectQuery(
      state({
        joins: [
          {
            id: "j",
            type: "FULL OUTER",
            table: "customers",
            alias: "",
            on: [{ id: "x", left: "customers.id", operator: "=", right: "orders.customer_id" }],
          },
        ],
      }),
      "mysql",
    );
    expect(result.sql).toContain("FULL OUTER JOIN customers ON customers.id = orders.customer_id");
    expect(result.warnings.join(" ")).toMatch(/does not support FULL OUTER JOIN/);
  });

  it("supports CROSS JOIN without ON", () => {
    const result = buildSelectQuery(
      state({ joins: [{ id: "j", type: "CROSS", table: "products", alias: "", on: [] }] }),
      "postgresql",
    );
    expect(result.sql).toContain("CROSS JOIN products");
  });

  it("errors when a join has no ON condition", () => {
    const result = buildSelectQuery(
      state({ joins: [{ id: "j", type: "LEFT", table: "products", alias: "", on: [] }] }),
      "postgresql",
    );
    expect(result.errors[0]).toMatch(/needs at least one ON condition/);
  });

  it("quotes identifiers per dialect", () => {
    const result = buildSelectQuery(
      { ...state({ columns: cols("order") }), table: "user" },
      "sqlserver",
    );
    expect(result.sql).toBe("SELECT [order]\nFROM [user];");
  });

  it("warns about non-aggregated columns missing from GROUP BY", () => {
    const result = buildSelectQuery(
      state({ columns: cols("status", "quantity"), groupBy: ["status"] }),
      "postgresql",
    );
    expect(result.warnings.join(" ")).toMatch(/not in GROUP BY/);
  });
});
