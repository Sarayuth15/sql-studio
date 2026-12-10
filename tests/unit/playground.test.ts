import { beforeEach, describe, expect, it } from "vitest";
import type { PlaygroundEngine } from "@/features/playground/engine";
import { SAMPLE_QUERIES, SAMPLE_TABLES } from "@/features/playground/sample-database";
import { createTestEngine } from "./helpers/engine";

let engine: PlaygroundEngine;

beforeEach(async () => {
  engine = await createTestEngine();
});

describe("PlaygroundEngine", () => {
  it("loads the six sample tables with data", () => {
    const tables = engine.listTables();
    expect(tables.map((t) => t.name).sort()).toEqual([...SAMPLE_TABLES].sort());
    for (const table of tables) expect(table.rowCount).toBeGreaterThan(0);
    const employees = tables.find((t) => t.name === "employees")!;
    expect(employees.columns.find((c) => c.name === "id")?.primaryKey).toBe(true);
  });

  it("executes queries and returns columns and rows", () => {
    const result = engine.execute("SELECT name, price FROM products WHERE id = 1");
    expect(result.ok).toBe(true);
    expect(result.results[0]).toMatchObject({
      columns: ["name", "price"],
      rows: [["Mechanical Keyboard", 89]],
      totalRows: 1,
      truncated: false,
    });
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("runs every built-in sample query", () => {
    for (const q of SAMPLE_QUERIES) {
      const result = engine.execute(q.sql);
      expect(result.error, q.title).toBeNull();
      expect(result.results[0].rows.length, q.title).toBeGreaterThan(0);
    }
  });

  it("returns one result set per SELECT and counts modified rows", () => {
    const result = engine.execute(
      "UPDATE products SET stock = stock + 1 WHERE category = 'Furniture'; SELECT 1 AS a; SELECT 2 AS b;",
    );
    expect(result.results).toHaveLength(2);
    expect(result.rowsModified).toBe(2);
  });

  it("reports errors clearly and keeps earlier results", () => {
    const result = engine.execute("SELECT 1 AS ok; SELECT * FROM missing_table;");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/no such table: missing_table/);
    expect(result.results).toHaveLength(1);
  });

  it("enforces foreign keys", () => {
    const result = engine.execute(
      "INSERT INTO orders (customer_id, product_id, quantity, order_date, status) VALUES (999, 1, 1, '2024-01-01', 'pending')",
    );
    expect(result.error).toMatch(/FOREIGN KEY constraint failed/);
  });

  it("truncates very large result sets for display", () => {
    const result = engine.execute(
      "WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < 50) SELECT x FROM n",
      10,
    );
    expect(result.results[0].rows).toHaveLength(10);
    expect(result.results[0].totalRows).toBe(50);
    expect(result.results[0].truncated).toBe(true);
  });

  it("resets to the original sample data", () => {
    engine.execute("DELETE FROM orders");
    expect(engine.execute("SELECT COUNT(*) FROM orders").results[0].rows[0][0]).toBe(0);
    engine.loadSampleDatabase();
    expect(engine.execute("SELECT COUNT(*) FROM orders").results[0].rows[0][0]).toBe(12);
  });

  it("can start from an empty database", () => {
    engine.loadEmptyDatabase();
    expect(engine.listTables()).toEqual([]);
  });

  it("exports the database as a SQLite file", () => {
    const bytes = engine.exportDatabase();
    expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe("SQLite format 3");
  });

  it("renders BLOB values as hex", () => {
    expect(engine.execute("SELECT X'CAFE' AS b").results[0].rows[0][0]).toBe("0xcafe");
  });
});
