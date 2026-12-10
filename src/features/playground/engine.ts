import type { Database, SqlJsStatic } from "sql.js";
import type { QueryResultSet } from "@/types/sql";
import { SAMPLE_DATABASE_SQL } from "./sample-database";

/**
 * In-browser SQL engine: SQLite compiled to WebAssembly (sql.js).
 * Everything runs locally in the page. Nothing is sent to a server and no real
 * database is ever contacted.
 */

export const MAX_RESULT_ROWS = 5000;

export interface StatementResult extends QueryResultSet {
  /** Total rows the statement returned before display truncation. */
  totalRows: number;
  truncated: boolean;
}

export interface ExecutionResult {
  ok: boolean;
  results: StatementResult[];
  /** Rows changed by the last INSERT/UPDATE/DELETE (sqlite3_changes). */
  rowsModified: number;
  durationMs: number;
  error: string | null;
}

export interface TableInfo {
  name: string;
  type: "table" | "view";
  rowCount: number | null;
  columns: {
    name: string;
    type: string;
    notNull: boolean;
    primaryKey: boolean;
    defaultValue: string | null;
  }[];
}

export type SqlJsLoader = () => Promise<SqlJsStatic>;

function normalizeValue(value: unknown): unknown {
  if (value instanceof Uint8Array) {
    return `0x${Array.from(value, (b) => b.toString(16).padStart(2, "0")).join("")}`;
  }
  return value;
}

export class PlaygroundEngine {
  private SQL: SqlJsStatic | null = null;
  private db: Database | null = null;

  constructor(private readonly loader: SqlJsLoader) {}

  get ready(): boolean {
    return this.db !== null;
  }

  async init(): Promise<void> {
    if (!this.SQL) this.SQL = await this.loader();
    if (!this.db) this.loadSampleDatabase();
  }

  /** Replace the current database with a fresh copy of the sample data. */
  loadSampleDatabase(): void {
    if (!this.SQL) throw new Error("Engine not initialised");
    this.db?.close();
    this.db = new this.SQL.Database();
    this.db.exec(SAMPLE_DATABASE_SQL);
  }

  /** Replace the current database with an empty one. */
  loadEmptyDatabase(): void {
    if (!this.SQL) throw new Error("Engine not initialised");
    this.db?.close();
    this.db = new this.SQL.Database();
    this.db.exec("PRAGMA foreign_keys = ON;");
  }

  private requireDb(): Database {
    if (!this.db) throw new Error("The sample database is not loaded yet.");
    return this.db;
  }

  execute(sql: string, maxRows = MAX_RESULT_ROWS): ExecutionResult {
    const db = this.requireDb();
    const results: StatementResult[] = [];
    const started = performance.now();
    const totalChanges = () => Number(db.exec("SELECT total_changes()")[0]?.values[0]?.[0] ?? 0);
    const changesBefore = totalChanges();
    try {
      for (const statement of db.iterateStatements(sql)) {
        try {
          const columns = statement.getColumnNames();
          const rows: unknown[][] = [];
          let totalRows = 0;
          while (statement.step()) {
            totalRows += 1;
            if (rows.length < maxRows) rows.push(statement.get().map(normalizeValue));
          }
          if (columns.length > 0) {
            results.push({ columns, rows, totalRows, truncated: totalRows > rows.length });
          }
        } finally {
          statement.free();
        }
      }
      const durationMs = performance.now() - started;
      return {
        ok: true,
        results,
        rowsModified: totalChanges() - changesBefore,
        durationMs,
        error: null,
      };
    } catch (error) {
      const durationMs = performance.now() - started;
      return {
        ok: false,
        results,
        rowsModified: totalChanges() - changesBefore,
        durationMs,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  listTables(): TableInfo[] {
    const db = this.requireDb();
    const objects = db.exec(
      "SELECT name, type FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name",
    );
    if (!objects.length) return [];
    return objects[0].values.map(([name, type]) => {
      const tableName = String(name);
      const escaped = tableName.replace(/"/g, '""');
      const info = db.exec(`PRAGMA table_info("${escaped}")`);
      let rowCount: number | null = null;
      try {
        const count = db.exec(`SELECT COUNT(*) FROM "${escaped}"`);
        rowCount = Number(count[0]?.values[0]?.[0] ?? 0);
      } catch {
        rowCount = null;
      }
      return {
        name: tableName,
        type: type === "view" ? "view" : "table",
        rowCount,
        columns: (info[0]?.values ?? []).map((row) => ({
          name: String(row[1]),
          type: String(row[2] || ""),
          notNull: row[3] === 1,
          primaryKey: Number(row[5]) > 0,
          defaultValue: row[4] === null ? null : String(row[4]),
        })),
      };
    });
  }

  /** Export the current database as a SQLite file. */
  exportDatabase(): Uint8Array {
    return this.requireDb().export();
  }

  close(): void {
    this.db?.close();
    this.db = null;
  }
}
