import type { DialectId } from "@/types/sql";

export type PaginationStyle = "limit-offset" | "offset-fetch";
export type AutoIncrementStyle =
  "identity-generated" | "auto-increment" | "identity" | "autoincrement";

export interface DialectFeatures {
  createDatabase: boolean;
  dropDatabase: boolean;
  ifNotExistsTable: boolean;
  ifExistsDrop: boolean;
  ifNotExistsIndex: boolean;
  truncate: boolean;
  rightJoin: boolean;
  fullOuterJoin: boolean;
  /** ALTER TABLE ... ALTER/MODIFY COLUMN type */
  alterColumnType: boolean;
  /** ALTER TABLE ... ADD CONSTRAINT */
  addConstraint: boolean;
  dropColumn: boolean;
  renameColumn: boolean;
  /** ALTER COLUMN SET/DROP DEFAULT */
  alterDefault: boolean;
  /** ALTER COLUMN SET NOT NULL */
  alterNullability: boolean;
  checkConstraint: boolean;
  booleanType: boolean;
}

export interface DialectDefinition {
  id: DialectId;
  label: string;
  shortLabel: string;
  /** sql-formatter `language` */
  formatterLanguage: "postgresql" | "mysql" | "transactsql" | "sqlite" | "sql";
  /** node-sql-parser build + database option, or null when no parser build fits */
  parser: { build: "postgresql" | "mysql" | "transactsql" | "sqlite"; database: string } | null;
  /** Monaco language id used for syntax highlighting */
  monacoLanguage: "pgsql" | "mysql" | "sql";
  identifierQuote: { open: string; close: string };
  pagination: PaginationStyle;
  autoIncrement: AutoIncrementStyle;
  features: DialectFeatures;
  dataTypes: string[];
  /** Data types that accept a length/precision argument, e.g. VARCHAR(255) */
  sizedTypes: string[];
  notes: string[];
}

const ALL_FEATURES: DialectFeatures = {
  createDatabase: true,
  dropDatabase: true,
  ifNotExistsTable: true,
  ifExistsDrop: true,
  ifNotExistsIndex: true,
  truncate: true,
  rightJoin: true,
  fullOuterJoin: true,
  alterColumnType: true,
  addConstraint: true,
  dropColumn: true,
  renameColumn: true,
  alterDefault: true,
  alterNullability: true,
  checkConstraint: true,
  booleanType: true,
};

export const DIALECTS: Record<DialectId, DialectDefinition> = {
  postgresql: {
    id: "postgresql",
    label: "PostgreSQL",
    shortLabel: "PG",
    formatterLanguage: "postgresql",
    parser: { build: "postgresql", database: "PostgresQL" },
    monacoLanguage: "pgsql",
    identifierQuote: { open: '"', close: '"' },
    pagination: "limit-offset",
    autoIncrement: "identity-generated",
    features: { ...ALL_FEATURES },
    dataTypes: [
      "SMALLINT",
      "INTEGER",
      "BIGINT",
      "SERIAL",
      "BIGSERIAL",
      "NUMERIC",
      "DECIMAL",
      "REAL",
      "DOUBLE PRECISION",
      "BOOLEAN",
      "CHAR",
      "VARCHAR",
      "TEXT",
      "DATE",
      "TIME",
      "TIMESTAMP",
      "TIMESTAMPTZ",
      "INTERVAL",
      "UUID",
      "JSON",
      "JSONB",
      "BYTEA",
    ],
    sizedTypes: ["CHAR", "VARCHAR", "NUMERIC", "DECIMAL"],
    notes: ["CREATE DATABASE cannot run inside a transaction block."],
  },
  mysql: {
    id: "mysql",
    label: "MySQL",
    shortLabel: "MySQL",
    formatterLanguage: "mysql",
    parser: { build: "mysql", database: "MySQL" },
    monacoLanguage: "mysql",
    identifierQuote: { open: "`", close: "`" },
    pagination: "limit-offset",
    autoIncrement: "auto-increment",
    features: { ...ALL_FEATURES, fullOuterJoin: false, ifNotExistsIndex: false },
    dataTypes: [
      "TINYINT",
      "SMALLINT",
      "INT",
      "INTEGER",
      "BIGINT",
      "DECIMAL",
      "FLOAT",
      "DOUBLE",
      "BOOLEAN",
      "CHAR",
      "VARCHAR",
      "TEXT",
      "MEDIUMTEXT",
      "LONGTEXT",
      "DATE",
      "TIME",
      "DATETIME",
      "TIMESTAMP",
      "YEAR",
      "JSON",
      "BLOB",
      "ENUM",
    ],
    sizedTypes: ["CHAR", "VARCHAR", "DECIMAL", "TINYINT", "INT"],
    notes: [
      "MySQL has no FULL OUTER JOIN; emulate it with LEFT JOIN ... UNION ... RIGHT JOIN.",
      "CHECK constraints are enforced from MySQL 8.0.16.",
      "BOOLEAN is an alias for TINYINT(1).",
    ],
  },
  sqlserver: {
    id: "sqlserver",
    label: "Microsoft SQL Server",
    shortLabel: "MSSQL",
    formatterLanguage: "transactsql",
    parser: { build: "transactsql", database: "TransactSQL" },
    monacoLanguage: "sql",
    identifierQuote: { open: "[", close: "]" },
    pagination: "offset-fetch",
    autoIncrement: "identity",
    features: {
      ...ALL_FEATURES,
      ifNotExistsTable: false,
      ifNotExistsIndex: false,
      booleanType: false,
    },
    dataTypes: [
      "TINYINT",
      "SMALLINT",
      "INT",
      "INTEGER",
      "BIGINT",
      "DECIMAL",
      "NUMERIC",
      "FLOAT",
      "REAL",
      "MONEY",
      "BIT",
      "CHAR",
      "VARCHAR",
      "NCHAR",
      "NVARCHAR",
      "TEXT",
      "DATE",
      "TIME",
      "DATETIME2",
      "DATETIMEOFFSET",
      "UNIQUEIDENTIFIER",
      "VARBINARY",
    ],
    sizedTypes: ["CHAR", "VARCHAR", "NCHAR", "NVARCHAR", "DECIMAL", "NUMERIC", "VARBINARY"],
    notes: [
      "OFFSET/FETCH requires an ORDER BY clause.",
      "There is no BOOLEAN type; BIT (0/1) is used instead.",
      "CREATE TABLE IF NOT EXISTS is not supported; check OBJECT_ID() instead.",
    ],
  },
  sqlite: {
    id: "sqlite",
    label: "SQLite",
    shortLabel: "SQLite",
    formatterLanguage: "sqlite",
    parser: { build: "sqlite", database: "Sqlite" },
    monacoLanguage: "sql",
    identifierQuote: { open: '"', close: '"' },
    pagination: "limit-offset",
    autoIncrement: "autoincrement",
    features: {
      ...ALL_FEATURES,
      createDatabase: false,
      dropDatabase: false,
      truncate: false,
      alterColumnType: false,
      addConstraint: false,
      alterDefault: false,
      alterNullability: false,
      booleanType: false,
    },
    dataTypes: ["INTEGER", "REAL", "NUMERIC", "TEXT", "BLOB"],
    sizedTypes: [],
    notes: [
      "SQLite uses dynamic typing with five storage classes (INTEGER, REAL, NUMERIC, TEXT, BLOB).",
      "RIGHT and FULL OUTER JOIN require SQLite 3.39 or newer.",
      "ALTER TABLE supports only RENAME TABLE, RENAME COLUMN, ADD COLUMN and DROP COLUMN.",
      "Databases are files: there is no CREATE DATABASE (use ATTACH DATABASE).",
    ],
  },
  ansi: {
    id: "ansi",
    label: "Standard SQL (ANSI)",
    shortLabel: "ANSI",
    formatterLanguage: "sql",
    parser: null,
    monacoLanguage: "sql",
    identifierQuote: { open: '"', close: '"' },
    pagination: "offset-fetch",
    autoIncrement: "identity-generated",
    features: {
      ...ALL_FEATURES,
      createDatabase: false,
      dropDatabase: false,
      ifNotExistsTable: false,
      ifExistsDrop: false,
      ifNotExistsIndex: false,
    },
    dataTypes: [
      "SMALLINT",
      "INTEGER",
      "BIGINT",
      "DECIMAL",
      "NUMERIC",
      "REAL",
      "DOUBLE PRECISION",
      "BOOLEAN",
      "CHAR",
      "VARCHAR",
      "DATE",
      "TIME",
      "TIMESTAMP",
    ],
    sizedTypes: ["CHAR", "VARCHAR", "DECIMAL", "NUMERIC"],
    notes: [
      "The SQL standard defines schemas, not databases: CREATE DATABASE is vendor-specific.",
      "IF [NOT] EXISTS is a common extension but not part of the standard.",
      "No parser is bundled for standard SQL, so tables and columns cannot be extracted.",
    ],
  },
};

export const DIALECT_LIST: DialectDefinition[] = Object.values(DIALECTS);

export const DEFAULT_DIALECT: DialectId = "postgresql";

export function getDialect(id: DialectId): DialectDefinition {
  return DIALECTS[id];
}

export function isDialectId(value: unknown): value is DialectId {
  return typeof value === "string" && value in DIALECTS;
}
