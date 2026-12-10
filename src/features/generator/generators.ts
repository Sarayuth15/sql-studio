import { getDialect } from "@/config/dialects";
import { buildSelectQuery, createInitialState } from "@/features/query-builder/build-query";
import { generateDdl } from "@/features/schema-designer/ddl";
import {
  parseValueList,
  renderCondition,
  type Condition,
  type ConditionOperator,
} from "@/lib/sql/conditions";
import { quoteIdentifier, toSqlLiteral, type QuoteMode } from "@/lib/sql/identifiers";
import type { SchemaProject } from "@/schemas/schema-project";
import type {
  AlterTableInput,
  CheckInput,
  CreateDatabaseInput,
  CreateTableInput,
  DeleteInput,
  DropDatabaseInput,
  DropTableInput,
  ForeignKeyInput,
  IndexInput,
  InsertInput,
  NotNullInput,
  PrimaryKeyInput,
  SelectInput,
  TruncateTableInput,
  UniqueInput,
  UpdateInput,
} from "@/schemas/generators";
import type { DialectId, GeneratedSql } from "@/types/sql";

const ok = (sql: string, warnings: string[] = []): GeneratedSql => ({ sql, warnings, errors: [] });
const fail = (...errors: string[]): GeneratedSql => ({ sql: "", warnings: [], errors });

function qf(dialect: DialectId, mode: QuoteMode = "auto") {
  return (name: string) => quoteIdentifier(name, dialect, mode);
}

function typeWithLength(type: string, length: string): string {
  const t = type.trim().toUpperCase();
  return length.trim()
    ? `${t}(${length.replace(/\s+/g, "").toUpperCase() === "MAX" ? "MAX" : length.replace(/\s+/g, "")})`
    : t;
}

function unsupported(dialect: DialectId, what: string, hint?: string): GeneratedSql {
  return fail(`${getDialect(dialect).label} does not support ${what}.${hint ? ` ${hint}` : ""}`);
}

interface ConditionRowInput {
  column: string;
  operator: ConditionOperator;
  value: string;
  value2?: string;
}

function whereClause(
  rows: ConditionRowInput[],
  dialect: DialectId,
  mode: QuoteMode,
  combinator: "AND" | "OR" = "AND",
): string {
  if (!rows.length) return "";
  const parts = rows.map((r, i) =>
    renderCondition(
      {
        kind: "condition",
        id: String(i),
        column: r.column,
        operator: r.operator,
        value: r.value,
        value2: r.value2,
      } satisfies Condition,
      dialect,
      mode,
    ),
  );
  return parts.join(` ${combinator} `);
}

/* ----------------------------- Database operations ----------------------------- */

export function generateCreateDatabase(
  input: CreateDatabaseInput,
  dialect: DialectId,
): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  const warnings: string[] = [];
  switch (dialect) {
    case "sqlite":
      return unsupported(
        dialect,
        "CREATE DATABASE",
        "An SQLite database is a file; use ATTACH DATABASE 'file.db' AS name to open another one.",
      );
    case "ansi":
      return unsupported(
        dialect,
        "CREATE DATABASE",
        "Standard SQL defines CREATE SCHEMA instead; databases are vendor-specific.",
      );
    case "postgresql": {
      if (input.ifNotExists)
        warnings.push(
          "PostgreSQL has no CREATE DATABASE IF NOT EXISTS; the option was not applied.",
        );
      if (input.collation)
        warnings.push(
          "PostgreSQL collation uses LC_COLLATE/LC_CTYPE locale names (for example en_US.UTF-8).",
        );
      const options = [
        input.charset ? `ENCODING '${input.charset}'` : "",
        input.collation ? `LC_COLLATE '${input.collation}'` : "",
      ].filter(Boolean);
      return ok(
        `CREATE DATABASE ${q(input.name)}${options.length ? ` ${options.join(" ")}` : ""};`,
        warnings,
      );
    }
    case "mysql": {
      const options = [
        input.charset ? `CHARACTER SET ${input.charset}` : "",
        input.collation ? `COLLATE ${input.collation}` : "",
      ].filter(Boolean);
      return ok(
        `CREATE DATABASE ${input.ifNotExists ? "IF NOT EXISTS " : ""}${q(input.name)}${options.length ? ` ${options.join(" ")}` : ""};`,
      );
    }
    case "sqlserver": {
      if (input.charset)
        warnings.push(
          "SQL Server sets the character set through the collation; the character set field was not used.",
        );
      const create = `CREATE DATABASE ${q(input.name)}${input.collation ? ` COLLATE ${input.collation}` : ""};`;
      if (input.ifNotExists) {
        warnings.push(
          "SQL Server has no CREATE DATABASE IF NOT EXISTS; the statement is wrapped in an IF DB_ID(...) IS NULL check instead.",
        );
        return ok(`IF DB_ID(N'${input.name}') IS NULL\n  ${create}`, warnings);
      }
      return ok(create, warnings);
    }
  }
}

export function generateDropDatabase(input: DropDatabaseInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  if (dialect === "sqlite")
    return unsupported(
      dialect,
      "DROP DATABASE",
      "Delete the database file, or DETACH an attached database.",
    );
  if (dialect === "ansi")
    return unsupported(dialect, "DROP DATABASE", "Standard SQL defines DROP SCHEMA instead.");
  const warnings = ["DROP DATABASE permanently deletes the database and all of its data."];
  if (dialect === "sqlserver" && input.ifExists)
    warnings.push("DROP DATABASE IF EXISTS needs SQL Server 2016 or newer.");
  return ok(`DROP DATABASE ${input.ifExists ? "IF EXISTS " : ""}${q(input.name)};`, warnings);
}

/* ------------------------------- Table operations ------------------------------- */

export function generateCreateTable(input: CreateTableInput, dialect: DialectId): GeneratedSql {
  const project: SchemaProject = {
    id: "generator",
    name: input.table,
    dialect,
    createdAt: 0,
    updatedAt: 0,
    relationships: [],
    tables: [
      {
        id: "t",
        name: input.table,
        position: { x: 0, y: 0 },
        indexes: [],
        checks: [],
        uniques: [],
        columns: input.columns.map((c, i) => ({
          id: `c${i}`,
          name: c.name,
          type: c.type,
          length: c.length,
          nullable: c.nullable,
          primaryKey: c.primaryKey,
          unique: c.unique,
          autoIncrement: c.autoIncrement,
          default: c.defaultValue.trim()
            ? { kind: c.defaultIsExpression ? "expression" : "literal", value: c.defaultValue }
            : { kind: "none", value: "" },
        })),
      },
    ],
  };
  return generateDdl(project, {
    dialect,
    ifNotExists: input.ifNotExists,
    includeComments: false,
    quoteMode: input.quoteMode,
  });
}

export function generateAlterTable(input: AlterTableInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  const d = getDialect(dialect);
  const table = q(input.table);
  const column = input.column ? q(input.column) : "";
  const type = typeWithLength(input.type, input.length);
  const def = () => {
    if (!input.defaultValue.trim()) return "";
    return input.defaultIsExpression
      ? input.defaultValue.trim()
      : toSqlLiteral(input.defaultValue, dialect);
  };
  const warnings: string[] = [];

  switch (input.operation) {
    case "add-column": {
      const keyword = dialect === "sqlserver" ? "ADD" : "ADD COLUMN";
      let sql = `ALTER TABLE ${table} ${keyword} ${column} ${type}`;
      if (!input.nullable) sql += " NOT NULL";
      if (def()) sql += ` DEFAULT ${def()}`;
      if (!input.nullable && !def())
        warnings.push(
          "Adding a NOT NULL column without a DEFAULT fails if the table already has rows.",
        );
      if (dialect === "sqlite" && !input.nullable && !def())
        warnings.push("SQLite requires a non-NULL DEFAULT when adding a NOT NULL column.");
      return ok(`${sql};`, warnings);
    }
    case "drop-column":
      if (dialect === "sqlite")
        warnings.push(
          "DROP COLUMN needs SQLite 3.35 or newer and fails if the column is indexed or part of a key.",
        );
      warnings.push("Dropping a column permanently deletes its data.");
      return ok(`ALTER TABLE ${table} DROP COLUMN ${column};`, warnings);
    case "rename-column":
      if (dialect === "sqlserver") {
        return ok(
          `EXEC sp_rename '${input.table}.${input.column}', '${input.newName}', 'COLUMN';`,
          ["SQL Server renames columns with the sp_rename procedure."],
        );
      }
      if (dialect === "mysql") warnings.push("RENAME COLUMN needs MySQL 8.0 or newer.");
      return ok(`ALTER TABLE ${table} RENAME COLUMN ${column} TO ${q(input.newName)};`, warnings);
    case "alter-type":
      if (!d.features.alterColumnType) {
        return unsupported(
          dialect,
          "changing a column type with ALTER TABLE",
          "Create a new table with the new definition, copy the data, then swap the tables.",
        );
      }
      if (dialect === "postgresql")
        return ok(`ALTER TABLE ${table} ALTER COLUMN ${column} TYPE ${type};`, [
          "PostgreSQL may need a USING clause when values cannot be cast automatically.",
        ]);
      if (dialect === "mysql") {
        return ok(
          `ALTER TABLE ${table} MODIFY COLUMN ${column} ${type}${input.nullable ? "" : " NOT NULL"};`,
          [
            "MODIFY COLUMN replaces the whole column definition. Restate NOT NULL, DEFAULT and other attributes you want to keep.",
          ],
        );
      }
      if (dialect === "sqlserver")
        return ok(
          `ALTER TABLE ${table} ALTER COLUMN ${column} ${type}${input.nullable ? " NULL" : " NOT NULL"};`,
        );
      return ok(`ALTER TABLE ${table} ALTER COLUMN ${column} SET DATA TYPE ${type};`);
    case "rename-table":
      if (dialect === "sqlserver")
        return ok(`EXEC sp_rename '${input.table}', '${input.newName}';`, [
          "SQL Server renames tables with the sp_rename procedure.",
        ]);
      if (dialect === "ansi")
        warnings.push(
          "Renaming tables is not part of the SQL standard; RENAME TO is the common form.",
        );
      return ok(`ALTER TABLE ${table} RENAME TO ${q(input.newName)};`, warnings);
    case "set-default":
      if (!d.features.alterDefault)
        return unsupported(
          dialect,
          "changing a column default with ALTER TABLE",
          "Recreate the table with the new default.",
        );
      if (dialect === "sqlserver") {
        const name = q(`df_${input.table.replace(/\./g, "_")}_${input.column}`);
        return ok(`ALTER TABLE ${table} ADD CONSTRAINT ${name} DEFAULT ${def()} FOR ${column};`, [
          "SQL Server stores defaults as named constraints. Drop an existing default constraint first if the column already has one.",
        ]);
      }
      return ok(`ALTER TABLE ${table} ALTER COLUMN ${column} SET DEFAULT ${def()};`);
    case "drop-default":
      if (!d.features.alterDefault)
        return unsupported(
          dialect,
          "dropping a column default with ALTER TABLE",
          "Recreate the table without the default.",
        );
      if (dialect === "sqlserver") {
        const name = q(`df_${input.table.replace(/\./g, "_")}_${input.column}`);
        return ok(`ALTER TABLE ${table} DROP CONSTRAINT ${name};`, [
          `This assumes the default constraint is named df_${input.table}_${input.column}. Look up the real name in sys.default_constraints if it was generated automatically.`,
        ]);
      }
      return ok(`ALTER TABLE ${table} ALTER COLUMN ${column} DROP DEFAULT;`);
  }
}

export function generateDropTable(input: DropTableInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  const d = getDialect(dialect);
  const warnings = ["DROP TABLE permanently deletes the table and its data."];
  let ifExists = "";
  if (input.ifExists) {
    if (d.features.ifExistsDrop) ifExists = "IF EXISTS ";
    else warnings.push(`${d.label} has no DROP TABLE IF EXISTS; the option was not applied.`);
  }
  if (dialect === "sqlserver" && input.ifExists)
    warnings.push("DROP TABLE IF EXISTS needs SQL Server 2016 or newer.");
  let cascade = "";
  if (input.cascade) {
    if (dialect === "postgresql" || dialect === "ansi") cascade = " CASCADE";
    else if (dialect === "mysql") {
      cascade = " CASCADE";
      warnings.push("MySQL accepts CASCADE for compatibility but ignores it.");
    } else
      warnings.push(
        `${d.label} does not support CASCADE on DROP TABLE; the option was not applied. Drop dependent objects first.`,
      );
  }
  return ok(`DROP TABLE ${ifExists}${q(input.table)}${cascade};`, warnings);
}

export function generateTruncateTable(input: TruncateTableInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  if (!getDialect(dialect).features.truncate) {
    return unsupported(
      dialect,
      "TRUNCATE TABLE",
      `Use DELETE FROM ${q(input.table)}; to remove all rows.`,
    );
  }
  const warnings = ["TRUNCATE removes every row in the table."];
  let options = "";
  if (input.restartIdentity) {
    if (dialect === "postgresql") options += " RESTART IDENTITY";
    else if (dialect === "ansi") options += " RESTART IDENTITY";
    else
      warnings.push(
        `${getDialect(dialect).label} resets identity values on TRUNCATE automatically; RESTART IDENTITY was not added.`,
      );
  }
  if (input.cascade) {
    if (dialect === "postgresql") options += " CASCADE";
    else
      warnings.push(
        `${getDialect(dialect).label} does not support TRUNCATE ... CASCADE; the option was not applied.`,
      );
  }
  if (dialect === "sqlserver" || dialect === "mysql")
    warnings.push("TRUNCATE fails on tables referenced by a foreign key.");
  return ok(`TRUNCATE TABLE ${q(input.table)}${options};`, warnings);
}

/* -------------------------------- Data operations ------------------------------- */

export function generateSelect(input: SelectInput, dialect: DialectId): GeneratedSql {
  const state = createInitialState(input.table);
  state.quoteMode = input.quoteMode;
  state.distinct = input.distinct;
  const cols =
    input.columns && input.columns !== "*"
      ? input.columns
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean)
      : [];
  state.columns = cols.map((c, i) => ({
    id: String(i),
    table: "",
    column: c,
    aggregate: "",
    alias: "",
  }));
  state.where = {
    kind: "group",
    id: "where",
    combinator: input.combinator,
    items: input.conditions.map((c, i) => ({
      kind: "condition",
      id: String(i),
      column: c.column,
      operator: c.operator,
      value: c.value,
      value2: c.value2,
    })),
  };
  if (input.orderBy)
    state.orderBy = [{ id: "o", column: input.orderBy, direction: input.orderDirection }];
  state.limit = input.limit === "" ? null : input.limit;
  const result = buildSelectQuery(state, dialect);
  // An empty column list is an explicit choice in this generator; keep the SELECT * hint short.
  return {
    ...result,
    warnings: result.warnings.map((w) =>
      w.startsWith("No columns selected")
        ? "SELECT * returns every column; list columns to select only what you need."
        : w,
    ),
  };
}

export function generateInsert(input: InsertInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  const errors: string[] = [];
  const warnings: string[] = [];
  const rows = input.rows.map((row, index) => {
    const values = parseValueList(row.values);
    if (values.length !== input.columns.length) {
      errors.push(
        `Row ${index + 1} has ${values.length} value(s) but ${input.columns.length} column(s) are listed.`,
      );
    }
    return `(${values.map((v) => toSqlLiteral(v, dialect)).join(", ")})`;
  });
  if (errors.length) return { sql: "", warnings, errors };
  if (dialect === "sqlserver" && rows.length > 1000)
    warnings.push("SQL Server accepts at most 1000 rows in one VALUES list.");
  const sql = `INSERT INTO ${q(input.table)} (${input.columns.map(q).join(", ")})\nVALUES\n  ${rows.join(",\n  ")};`;
  return ok(sql, warnings);
}

export function generateUpdate(input: UpdateInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  const warnings: string[] = [];
  const set = input.assignments.map(
    (a) => `${q(a.column)} = ${a.isExpression ? a.value.trim() : toSqlLiteral(a.value, dialect)}`,
  );
  const where = whereClause(input.conditions, dialect, input.quoteMode);
  if (!where) warnings.push("This UPDATE has no WHERE clause and changes every row in the table.");
  return ok(
    `UPDATE ${q(input.table)}\nSET ${set.join(",\n    ")}${where ? `\nWHERE ${where}` : ""};`,
    warnings,
  );
}

export function generateDelete(input: DeleteInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  const where = whereClause(input.conditions, dialect, input.quoteMode);
  const warnings = where
    ? []
    : ["This DELETE has no WHERE clause and removes every row in the table."];
  return ok(`DELETE FROM ${q(input.table)}${where ? `\nWHERE ${where}` : ""};`, warnings);
}

/* ---------------------------- Relationship operations --------------------------- */

const SQLITE_CONSTRAINT_HINT =
  "SQLite cannot add constraints to an existing table. Define it in CREATE TABLE (see the CREATE TABLE generator or the Schema Designer), or rebuild the table.";

export function generatePrimaryKey(input: PrimaryKeyInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  if (!getDialect(dialect).features.addConstraint)
    return unsupported(dialect, "ALTER TABLE ... ADD CONSTRAINT", SQLITE_CONSTRAINT_HINT);
  return ok(
    `ALTER TABLE ${q(input.table)}\n  ADD CONSTRAINT ${q(input.constraintName)} PRIMARY KEY (${input.columns.map(q).join(", ")});`,
    ["Primary key columns must be NOT NULL and contain unique values, or the statement fails."],
  );
}

export function generateForeignKey(input: ForeignKeyInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  if (!getDialect(dialect).features.addConstraint)
    return unsupported(dialect, "ALTER TABLE ... ADD CONSTRAINT", SQLITE_CONSTRAINT_HINT);
  if (input.columns.length !== input.refColumns.length) {
    return fail(
      `The foreign key lists ${input.columns.length} column(s) but references ${input.refColumns.length}.`,
    );
  }
  const warnings: string[] = [];
  const actions: string[] = [];
  for (const [label, action] of [
    ["ON DELETE", input.onDelete],
    ["ON UPDATE", input.onUpdate],
  ] as const) {
    if (action === "NO ACTION") continue;
    if (dialect === "sqlserver" && action === "RESTRICT") {
      warnings.push(
        `SQL Server has no RESTRICT action; ${label} RESTRICT was left out (NO ACTION is the default).`,
      );
      continue;
    }
    if (dialect === "mysql" && action === "SET DEFAULT")
      warnings.push(`MySQL (InnoDB) rejects ${label} SET DEFAULT.`);
    actions.push(`${label} ${action}`);
  }
  const sql = `ALTER TABLE ${q(input.table)}\n  ADD CONSTRAINT ${q(input.constraintName)} FOREIGN KEY (${input.columns.map(q).join(", ")})\n  REFERENCES ${q(input.refTable)} (${input.refColumns.map(q).join(", ")})${actions.length ? `\n  ${actions.join(" ")}` : ""};`;
  return ok(sql, warnings);
}

export function generateUnique(input: UniqueInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  if (!getDialect(dialect).features.addConstraint) {
    return unsupported(
      dialect,
      "ALTER TABLE ... ADD CONSTRAINT UNIQUE",
      'Use the INDEX generator with "Unique index" checked to enforce uniqueness instead.',
    );
  }
  return ok(
    `ALTER TABLE ${q(input.table)}\n  ADD CONSTRAINT ${q(input.constraintName)} UNIQUE (${input.columns.map(q).join(", ")});`,
  );
}

export function generateIndex(input: IndexInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  const d = getDialect(dialect);
  const warnings: string[] = [];
  let ine = "";
  if (input.ifNotExists) {
    if (d.features.ifNotExistsIndex) ine = "IF NOT EXISTS ";
    else
      warnings.push(
        `${d.label} does not support CREATE INDEX IF NOT EXISTS; the option was not applied.`,
      );
  }
  return ok(
    `CREATE ${input.unique ? "UNIQUE " : ""}INDEX ${ine}${q(input.indexName)}\n  ON ${q(input.table)} (${input.columns.map(q).join(", ")});`,
    warnings,
  );
}

export function generateCheck(input: CheckInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  if (!getDialect(dialect).features.addConstraint)
    return unsupported(dialect, "ALTER TABLE ... ADD CONSTRAINT CHECK", SQLITE_CONSTRAINT_HINT);
  const warnings =
    dialect === "mysql"
      ? [
          "MySQL enforces CHECK constraints from version 8.0.16; older versions parse and ignore them.",
        ]
      : [];
  return ok(
    `ALTER TABLE ${q(input.table)}\n  ADD CONSTRAINT ${q(input.constraintName)} CHECK (${input.expression});`,
    warnings,
  );
}

export function generateNotNull(input: NotNullInput, dialect: DialectId): GeneratedSql {
  const q = qf(dialect, input.quoteMode);
  const d = getDialect(dialect);
  if (!d.features.alterNullability) {
    return unsupported(
      dialect,
      "changing NOT NULL on an existing column",
      "Recreate the table with the new column definition and copy the data.",
    );
  }
  const table = q(input.table);
  const column = q(input.column);
  const nullSql = input.action === "set" ? "NOT NULL" : "NULL";
  if (dialect === "mysql" || dialect === "sqlserver") {
    if (!input.type)
      return fail(
        `${d.label} needs the column's data type to change its nullability. Enter the current type.`,
      );
    const type = typeWithLength(input.type, input.length);
    if (dialect === "mysql") {
      return ok(`ALTER TABLE ${table} MODIFY COLUMN ${column} ${type} ${nullSql};`, [
        "MODIFY COLUMN replaces the whole column definition. Restate DEFAULT and other attributes you want to keep.",
        ...(input.action === "set"
          ? ["The statement fails if the column already contains NULL values."]
          : []),
      ]);
    }
    return ok(
      `ALTER TABLE ${table} ALTER COLUMN ${column} ${type} ${nullSql};`,
      input.action === "set"
        ? ["The statement fails if the column already contains NULL values."]
        : [],
    );
  }
  const verb = input.action === "set" ? "SET NOT NULL" : "DROP NOT NULL";
  return ok(
    `ALTER TABLE ${table} ALTER COLUMN ${column} ${verb};`,
    input.action === "set"
      ? ["The statement fails if the column already contains NULL values."]
      : [],
  );
}
