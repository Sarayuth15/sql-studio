import type { z } from "zod";
import * as s from "@/schemas/generators";
import type { DialectId, GeneratedSql } from "@/types/sql";
import * as g from "./generators";

export type FieldSpec =
  | {
      kind: "text";
      name: string;
      label: string;
      placeholder?: string;
      help?: string;
      mono?: boolean;
      visibleWhen?: (v: Record<string, unknown>) => boolean;
    }
  | { kind: "textarea"; name: string; label: string; placeholder?: string; help?: string }
  | {
      kind: "checkbox";
      name: string;
      label: string;
      help?: string;
      visibleWhen?: (v: Record<string, unknown>) => boolean;
    }
  | {
      kind: "select";
      name: string;
      label: string;
      options: { value: string; label: string }[];
      help?: string;
      visibleWhen?: (v: Record<string, unknown>) => boolean;
    }
  | {
      kind: "type";
      name: string;
      label: string;
      lengthName?: string;
      help?: string;
      visibleWhen?: (v: Record<string, unknown>) => boolean;
    }
  | { kind: "columns"; name: string; label: string }
  | { kind: "conditions"; name: string; label: string; help?: string }
  | { kind: "assignments"; name: string; label: string }
  | { kind: "rows"; name: string; label: string; help?: string };

export type GeneratorGroup = "Database" | "Table" | "Data" | "Relationship";

export interface GeneratorDefinition {
  id: string;
  group: GeneratorGroup;
  label: string;
  description: string;
  schema: z.ZodType;
  defaults: Record<string, unknown>;
  fields: FieldSpec[];
  generate: (values: never, dialect: DialectId) => GeneratedSql;
}

function define<S extends z.ZodType>(def: {
  id: string;
  group: GeneratorGroup;
  label: string;
  description: string;
  schema: S;
  defaults: z.input<S>;
  fields: FieldSpec[];
  generate: (values: z.output<S>, dialect: DialectId) => GeneratedSql;
}): GeneratorDefinition {
  return def as unknown as GeneratorDefinition;
}

const referentialOptions = ["NO ACTION", "RESTRICT", "CASCADE", "SET NULL", "SET DEFAULT"].map(
  (v) => ({ value: v, label: v }),
);
const quoteField: FieldSpec = {
  kind: "select",
  name: "quoteMode",
  label: "Identifier quoting",
  options: [
    { value: "auto", label: "Only when needed" },
    { value: "always", label: "Always quote" },
  ],
};
const tableField = (help?: string): FieldSpec => ({
  kind: "text",
  name: "table",
  label: "Table",
  placeholder: "orders or sales.orders",
  mono: true,
  help,
});

export const GENERATORS: GeneratorDefinition[] = [
  define({
    id: "create-database",
    group: "Database",
    label: "CREATE DATABASE",
    description: "Create a new database. Not available in SQLite or standard SQL.",
    schema: s.createDatabaseSchema,
    defaults: { name: "shop", ifNotExists: true, charset: "", collation: "", quoteMode: "auto" },
    fields: [
      { kind: "text", name: "name", label: "Database name", mono: true },
      { kind: "checkbox", name: "ifNotExists", label: "IF NOT EXISTS" },
      {
        kind: "text",
        name: "charset",
        label: "Character set / encoding (optional)",
        placeholder: "utf8mb4 or UTF8",
        mono: true,
      },
      {
        kind: "text",
        name: "collation",
        label: "Collation (optional)",
        placeholder: "utf8mb4_unicode_ci",
        mono: true,
      },
      quoteField,
    ],
    generate: g.generateCreateDatabase,
  }),
  define({
    id: "drop-database",
    group: "Database",
    label: "DROP DATABASE",
    description: "Delete a database and everything in it.",
    schema: s.dropDatabaseSchema,
    defaults: { name: "shop", ifExists: true, quoteMode: "auto" },
    fields: [
      { kind: "text", name: "name", label: "Database name", mono: true },
      { kind: "checkbox", name: "ifExists", label: "IF EXISTS" },
      quoteField,
    ],
    generate: g.generateDropDatabase,
  }),
  define({
    id: "create-table",
    group: "Table",
    label: "CREATE TABLE",
    description: "Define a table with columns, keys, defaults and constraints.",
    schema: s.createTableSchema,
    defaults: {
      table: "customers",
      ifNotExists: false,
      quoteMode: "auto",
      columns: [
        {
          name: "id",
          type: "INTEGER",
          length: "",
          nullable: false,
          primaryKey: true,
          unique: false,
          autoIncrement: true,
          defaultValue: "",
          defaultIsExpression: false,
        },
        {
          name: "email",
          type: "VARCHAR",
          length: "255",
          nullable: false,
          primaryKey: false,
          unique: true,
          autoIncrement: false,
          defaultValue: "",
          defaultIsExpression: false,
        },
        {
          name: "created_at",
          type: "TIMESTAMP",
          length: "",
          nullable: false,
          primaryKey: false,
          unique: false,
          autoIncrement: false,
          defaultValue: "CURRENT_TIMESTAMP",
          defaultIsExpression: true,
        },
      ],
    },
    fields: [
      tableField(),
      { kind: "checkbox", name: "ifNotExists", label: "IF NOT EXISTS" },
      { kind: "columns", name: "columns", label: "Columns" },
      quoteField,
    ],
    generate: g.generateCreateTable,
  }),
  define({
    id: "alter-table",
    group: "Table",
    label: "ALTER TABLE",
    description: "Add, drop, rename or change columns, rename a table, or change defaults.",
    schema: s.alterTableSchema,
    defaults: {
      table: "customers",
      operation: "add-column",
      column: "phone",
      newName: "",
      type: "VARCHAR",
      length: "30",
      nullable: true,
      defaultValue: "",
      defaultIsExpression: false,
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      {
        kind: "select",
        name: "operation",
        label: "Operation",
        options: [
          { value: "add-column", label: "Add column" },
          { value: "drop-column", label: "Drop column" },
          { value: "rename-column", label: "Rename column" },
          { value: "alter-type", label: "Change column type" },
          { value: "rename-table", label: "Rename table" },
          { value: "set-default", label: "Set column default" },
          { value: "drop-default", label: "Drop column default" },
        ],
      },
      {
        kind: "text",
        name: "column",
        label: "Column",
        mono: true,
        visibleWhen: (v) => v.operation !== "rename-table",
      },
      {
        kind: "text",
        name: "newName",
        label: "New name",
        mono: true,
        visibleWhen: (v) => v.operation === "rename-column" || v.operation === "rename-table",
      },
      {
        kind: "type",
        name: "type",
        lengthName: "length",
        label: "Data type",
        visibleWhen: (v) => v.operation === "add-column" || v.operation === "alter-type",
      },
      {
        kind: "checkbox",
        name: "nullable",
        label: "Nullable",
        visibleWhen: (v) => v.operation === "add-column" || v.operation === "alter-type",
      },
      {
        kind: "text",
        name: "defaultValue",
        label: "Default value",
        mono: true,
        visibleWhen: (v) => v.operation === "add-column" || v.operation === "set-default",
      },
      {
        kind: "checkbox",
        name: "defaultIsExpression",
        label: "Default is an SQL expression (e.g. CURRENT_TIMESTAMP)",
        visibleWhen: (v) => v.operation === "add-column" || v.operation === "set-default",
      },
      quoteField,
    ],
    generate: g.generateAlterTable,
  }),
  define({
    id: "drop-table",
    group: "Table",
    label: "DROP TABLE",
    description: "Delete a table and its data.",
    schema: s.dropTableSchema,
    defaults: { table: "customers", ifExists: true, cascade: false, quoteMode: "auto" },
    fields: [
      tableField(),
      { kind: "checkbox", name: "ifExists", label: "IF EXISTS" },
      { kind: "checkbox", name: "cascade", label: "CASCADE (also drop dependent objects)" },
      quoteField,
    ],
    generate: g.generateDropTable,
  }),
  define({
    id: "truncate-table",
    group: "Table",
    label: "TRUNCATE TABLE",
    description: "Remove every row quickly. Not available in SQLite.",
    schema: s.truncateTableSchema,
    defaults: { table: "orders", restartIdentity: false, cascade: false, quoteMode: "auto" },
    fields: [
      tableField(),
      { kind: "checkbox", name: "restartIdentity", label: "RESTART IDENTITY (PostgreSQL)" },
      { kind: "checkbox", name: "cascade", label: "CASCADE (PostgreSQL)" },
      quoteField,
    ],
    generate: g.generateTruncateTable,
  }),
  define({
    id: "select",
    group: "Data",
    label: "SELECT",
    description:
      "Read rows with filters, sorting and a row limit. For joins and grouping use the Query Builder.",
    schema: s.selectSchema,
    defaults: {
      table: "products",
      columns: "id, name, price",
      distinct: false,
      conditions: [{ column: "price", operator: ">", value: "20", value2: "" }],
      combinator: "AND",
      orderBy: "price",
      orderDirection: "DESC",
      limit: "10",
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      {
        kind: "text",
        name: "columns",
        label: "Columns (comma separated, empty for *)",
        mono: true,
      },
      { kind: "checkbox", name: "distinct", label: "DISTINCT" },
      { kind: "conditions", name: "conditions", label: "WHERE conditions" },
      {
        kind: "select",
        name: "combinator",
        label: "Combine conditions with",
        options: [
          { value: "AND", label: "AND" },
          { value: "OR", label: "OR" },
        ],
      },
      { kind: "text", name: "orderBy", label: "ORDER BY column (optional)", mono: true },
      {
        kind: "select",
        name: "orderDirection",
        label: "Direction",
        options: [
          { value: "ASC", label: "ASC" },
          { value: "DESC", label: "DESC" },
        ],
      },
      { kind: "text", name: "limit", label: "Row limit (optional)", placeholder: "10" },
      quoteField,
    ],
    generate: g.generateSelect,
  }),
  define({
    id: "insert",
    group: "Data",
    label: "INSERT",
    description: "Insert one or more rows.",
    schema: s.insertSchema,
    defaults: {
      table: "customers",
      columns: "name, email, city",
      rows: [
        { values: "Dara, dara@example.com, Phnom Penh" },
        { values: "'O''Neil', oneil@example.com, NULL" },
      ],
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      { kind: "text", name: "columns", label: "Columns (comma separated)", mono: true },
      {
        kind: "rows",
        name: "rows",
        label: "Rows",
        help: "One row per line of values, separated by commas. Numbers, NULL and TRUE/FALSE are kept; other values become quoted text. Wrap text containing commas in single quotes.",
      },
      quoteField,
    ],
    generate: g.generateInsert,
  }),
  define({
    id: "update",
    group: "Data",
    label: "UPDATE",
    description: "Change values in matching rows.",
    schema: s.updateSchema,
    defaults: {
      table: "products",
      assignments: [{ column: "price", value: "19.99", isExpression: false }],
      conditions: [{ column: "id", operator: "=", value: "2", value2: "" }],
      allowAllRows: false,
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      { kind: "assignments", name: "assignments", label: "SET" },
      { kind: "conditions", name: "conditions", label: "WHERE conditions (combined with AND)" },
      {
        kind: "checkbox",
        name: "allowAllRows",
        label: "I understand that without WHERE every row is updated",
      },
      quoteField,
    ],
    generate: g.generateUpdate,
  }),
  define({
    id: "delete",
    group: "Data",
    label: "DELETE",
    description: "Remove matching rows.",
    schema: s.deleteSchema,
    defaults: {
      table: "orders",
      conditions: [{ column: "status", operator: "=", value: "cancelled", value2: "" }],
      allowAllRows: false,
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      { kind: "conditions", name: "conditions", label: "WHERE conditions (combined with AND)" },
      {
        kind: "checkbox",
        name: "allowAllRows",
        label: "I understand that without WHERE every row is deleted",
      },
      quoteField,
    ],
    generate: g.generateDelete,
  }),
  define({
    id: "primary-key",
    group: "Relationship",
    label: "PRIMARY KEY",
    description: "Add a primary key to an existing table.",
    schema: s.primaryKeySchema,
    defaults: {
      table: "order_items",
      constraintName: "pk_order_items",
      columns: "order_id, product_id",
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      { kind: "text", name: "constraintName", label: "Constraint name", mono: true },
      { kind: "text", name: "columns", label: "Key columns (comma separated)", mono: true },
      quoteField,
    ],
    generate: g.generatePrimaryKey,
  }),
  define({
    id: "foreign-key",
    group: "Relationship",
    label: "FOREIGN KEY",
    description: "Link a column to a key in another table.",
    schema: s.foreignKeySchema,
    defaults: {
      table: "orders",
      constraintName: "fk_orders_customer",
      columns: "customer_id",
      refTable: "customers",
      refColumns: "id",
      onDelete: "NO ACTION",
      onUpdate: "NO ACTION",
      quoteMode: "auto",
    },
    fields: [
      tableField("The table that holds the reference"),
      { kind: "text", name: "constraintName", label: "Constraint name", mono: true },
      { kind: "text", name: "columns", label: "Column(s)", mono: true },
      { kind: "text", name: "refTable", label: "Referenced table", mono: true },
      { kind: "text", name: "refColumns", label: "Referenced column(s)", mono: true },
      { kind: "select", name: "onDelete", label: "ON DELETE", options: referentialOptions },
      { kind: "select", name: "onUpdate", label: "ON UPDATE", options: referentialOptions },
      quoteField,
    ],
    generate: g.generateForeignKey,
  }),
  define({
    id: "unique",
    group: "Relationship",
    label: "UNIQUE",
    description: "Require values (or combinations) to be unique.",
    schema: s.uniqueSchema,
    defaults: {
      table: "customers",
      constraintName: "uq_customers_email",
      columns: "email",
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      { kind: "text", name: "constraintName", label: "Constraint name", mono: true },
      { kind: "text", name: "columns", label: "Column(s)", mono: true },
      quoteField,
    ],
    generate: g.generateUnique,
  }),
  define({
    id: "index",
    group: "Relationship",
    label: "INDEX",
    description: "Create an index to speed up lookups.",
    schema: s.indexSchema,
    defaults: {
      table: "orders",
      indexName: "idx_orders_status_date",
      columns: "status, order_date",
      unique: false,
      ifNotExists: false,
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      { kind: "text", name: "indexName", label: "Index name", mono: true },
      { kind: "text", name: "columns", label: "Column(s) in index order", mono: true },
      { kind: "checkbox", name: "unique", label: "Unique index" },
      { kind: "checkbox", name: "ifNotExists", label: "IF NOT EXISTS" },
      quoteField,
    ],
    generate: g.generateIndex,
  }),
  define({
    id: "check",
    group: "Relationship",
    label: "CHECK",
    description: "Add a rule every row must satisfy.",
    schema: s.checkSchema,
    defaults: {
      table: "products",
      constraintName: "ck_products_price",
      expression: "price >= 0",
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      { kind: "text", name: "constraintName", label: "Constraint name", mono: true },
      {
        kind: "text",
        name: "expression",
        label: "Condition",
        mono: true,
        help: "A boolean SQL expression, e.g. quantity > 0. ';' and comments are not allowed.",
      },
      quoteField,
    ],
    generate: g.generateCheck,
  }),
  define({
    id: "not-null",
    group: "Relationship",
    label: "NOT NULL",
    description: "Make an existing column required, or optional again.",
    schema: s.notNullSchema,
    defaults: {
      table: "customers",
      column: "email",
      action: "set",
      type: "VARCHAR",
      length: "255",
      quoteMode: "auto",
    },
    fields: [
      tableField(),
      { kind: "text", name: "column", label: "Column", mono: true },
      {
        kind: "select",
        name: "action",
        label: "Change",
        options: [
          { value: "set", label: "SET NOT NULL" },
          { value: "drop", label: "DROP NOT NULL (allow NULL)" },
        ],
      },
      {
        kind: "type",
        name: "type",
        lengthName: "length",
        label: "Current data type (required for MySQL and SQL Server)",
      },
      quoteField,
    ],
    generate: g.generateNotNull,
  }),
];

export const GENERATOR_GROUPS: { group: GeneratorGroup; label: string }[] = [
  { group: "Database", label: "Database operations" },
  { group: "Table", label: "Table operations" },
  { group: "Data", label: "Data operations" },
  { group: "Relationship", label: "Keys & constraints" },
];

export function runGenerator(
  def: GeneratorDefinition,
  values: unknown,
  dialect: DialectId,
): { result: GeneratedSql | null; issues: string[] } {
  const parsed = def.schema.safeParse(values);
  if (!parsed.success) {
    return {
      result: null,
      issues: parsed.error.issues.map((i) => `${i.path.join(".") || "form"}: ${i.message}`),
    };
  }
  return {
    result: (def.generate as (v: unknown, d: DialectId) => GeneratedSql)(parsed.data, dialect),
    issues: [],
  };
}
