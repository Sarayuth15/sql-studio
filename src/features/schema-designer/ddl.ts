import { getDialect } from "@/config/dialects";
import { quoteIdentifier, toSqlLiteral, type QuoteMode } from "@/lib/sql/identifiers";
import type { DialectId, GeneratedSql } from "@/types/sql";
import type {
  SchemaColumn,
  SchemaProject,
  SchemaRelationship,
  SchemaTable,
} from "@/schemas/schema-project";

export interface DdlOptions {
  dialect: DialectId;
  includeDropStatements: boolean;
  ifNotExists: boolean;
  includeComments: boolean;
  quoteMode: QuoteMode;
}

const INTEGER_TYPES = new Set([
  "SMALLINT",
  "INTEGER",
  "INT",
  "BIGINT",
  "TINYINT",
  "SERIAL",
  "BIGSERIAL",
]);
const KEYWORD_DEFAULTS = new Set([
  "CURRENT_TIMESTAMP",
  "CURRENT_DATE",
  "CURRENT_TIME",
  "NULL",
  "TRUE",
  "FALSE",
]);

export interface ProjectIssue {
  severity: "error" | "warning";
  message: string;
}

/** Structural checks run before DDL is generated. */
export function validateProject(
  project: SchemaProject,
  dialect: DialectId = project.dialect,
): ProjectIssue[] {
  const issues: ProjectIssue[] = [];
  const d = getDialect(dialect);
  const tableNames = new Map<string, number>();
  for (const table of project.tables) {
    const key = table.name.toLowerCase();
    tableNames.set(key, (tableNames.get(key) ?? 0) + 1);
    if (table.columns.length === 0)
      issues.push({ severity: "error", message: `Table "${table.name}" has no columns.` });
    const columnNames = new Set<string>();
    for (const column of table.columns) {
      const ck = column.name.toLowerCase();
      if (columnNames.has(ck))
        issues.push({
          severity: "error",
          message: `Table "${table.name}" has more than one column named "${column.name}".`,
        });
      columnNames.add(ck);
      const baseType = column.type.toUpperCase();
      // SQLite accepts any type name (type affinity), so only check other dialects.
      if (dialect !== "sqlite" && !d.dataTypes.includes(baseType)) {
        issues.push({
          severity: "warning",
          message: `${table.name}.${column.name}: ${column.type} is not in the ${d.label} type list.`,
        });
      }
      if (column.autoIncrement && !INTEGER_TYPES.has(baseType)) {
        issues.push({
          severity: "warning",
          message: `${table.name}.${column.name}: auto-increment is normally used with integer types.`,
        });
      }
      if (column.primaryKey && column.nullable) {
        issues.push({
          severity: "warning",
          message: `${table.name}.${column.name}: primary key columns are always NOT NULL; nullable was ignored.`,
        });
      }
    }
    for (const index of table.indexes) {
      for (const colId of index.columns) {
        if (!table.columns.some((c) => c.id === colId))
          issues.push({
            severity: "error",
            message: `Index "${index.name}" refers to a missing column.`,
          });
      }
    }
  }
  for (const [nameKey, count] of tableNames) {
    if (count > 1)
      issues.push({ severity: "error", message: `More than one table is named "${nameKey}".` });
  }
  for (const rel of project.relationships) {
    const from = project.tables.find((t) => t.id === rel.fromTable);
    const to = project.tables.find((t) => t.id === rel.toTable);
    const fromCol = from?.columns.find((c) => c.id === rel.fromColumn);
    const toCol = to?.columns.find((c) => c.id === rel.toColumn);
    if (!from || !to || !fromCol || !toCol) {
      issues.push({
        severity: "error",
        message: `Relationship "${rel.name}" refers to a table or column that no longer exists.`,
      });
      continue;
    }
    const targetIsKey =
      toCol.primaryKey && to.columns.filter((c) => c.primaryKey).length === 1
        ? true
        : toCol.unique ||
          to.uniques.some((u) => u.columns.length === 1 && u.columns[0] === toCol.id);
    if (!targetIsKey) {
      issues.push({
        severity: "warning",
        message: `Relationship "${rel.name}": ${to.name}.${toCol.name} should be a primary key or unique column to be referenced.`,
      });
    }
    if (rel.onDelete === "SET NULL" && !fromCol.nullable) {
      issues.push({
        severity: "warning",
        message: `Relationship "${rel.name}": ON DELETE SET NULL needs ${from.name}.${fromCol.name} to be nullable.`,
      });
    }
  }
  return issues;
}

function columnType(column: SchemaColumn, dialect: DialectId): string {
  const type = column.type.toUpperCase();
  const d = getDialect(dialect);
  if (column.length && (d.sizedTypes.includes(type) || dialect === "sqlite")) {
    return `${type}(${column.length.replace(/\s+/g, "")})`;
  }
  return type;
}

function renderDefault(column: SchemaColumn, dialect: DialectId): string {
  if (column.default.kind === "none") return "";
  const value = column.default.value.trim();
  if (column.default.kind === "literal") return ` DEFAULT ${toSqlLiteral(value, dialect)}`;
  if (
    dialect === "sqlite" &&
    !KEYWORD_DEFAULTS.has(value.toUpperCase()) &&
    !/^\(.*\)$/.test(value)
  ) {
    return ` DEFAULT (${value})`;
  }
  return ` DEFAULT ${value}`;
}

function referentialClause(
  rel: SchemaRelationship,
  dialect: DialectId,
  warnings: string[],
): string {
  const parts: string[] = [];
  for (const [label, action] of [
    ["ON DELETE", rel.onDelete],
    ["ON UPDATE", rel.onUpdate],
  ] as const) {
    if (action === "NO ACTION") continue;
    if (dialect === "sqlserver" && action === "RESTRICT") {
      warnings.push(
        `SQL Server has no RESTRICT action; ${label} RESTRICT on "${rel.name}" was left out (NO ACTION is the default and behaves similarly).`,
      );
      continue;
    }
    if (dialect === "mysql" && action === "SET DEFAULT") {
      warnings.push(`MySQL (InnoDB) rejects ${label} SET DEFAULT used by "${rel.name}".`);
    }
    parts.push(`${label} ${action}`);
  }
  return parts.length ? ` ${parts.join(" ")}` : "";
}

/** Order tables so referenced tables come first. Returns the order and FK edges that point "forward". */
function orderTables(project: SchemaProject): { ordered: SchemaTable[]; deferred: Set<string> } {
  const byId = new Map(project.tables.map((t) => [t.id, t]));
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: SchemaTable[] = [];
  const deferred = new Set<string>();

  const visit = (table: SchemaTable) => {
    if (visited.has(table.id)) return;
    visiting.add(table.id);
    for (const rel of project.relationships.filter(
      (r) => r.fromTable === table.id && r.toTable !== table.id,
    )) {
      const target = byId.get(rel.toTable);
      if (!target) continue;
      if (visiting.has(target.id)) {
        deferred.add(rel.id); // cycle: add later with ALTER TABLE
        continue;
      }
      visit(target);
    }
    visiting.delete(table.id);
    visited.add(table.id);
    ordered.push(table);
  };
  project.tables.forEach(visit);
  return { ordered, deferred };
}

export function generateDdl(
  project: SchemaProject,
  options: Partial<DdlOptions> = {},
): GeneratedSql {
  const opts: DdlOptions = {
    dialect: project.dialect,
    includeDropStatements: false,
    ifNotExists: false,
    includeComments: true,
    quoteMode: "auto",
    ...options,
  };
  const { dialect } = opts;
  const d = getDialect(dialect);
  const warnings: string[] = [];
  const issues = validateProject(project, dialect);
  const errors = issues.filter((i) => i.severity === "error").map((i) => i.message);
  warnings.push(...issues.filter((i) => i.severity === "warning").map((i) => i.message));
  if (errors.length) return { sql: "", warnings, errors };
  if (project.tables.length === 0)
    return { sql: "", warnings, errors: ["Add at least one table."] };

  const q = (n: string) => quoteIdentifier(n, dialect, opts.quoteMode);
  const tableById = new Map(project.tables.map((t) => [t.id, t]));
  const colName = (tableId: string, colId: string) =>
    tableById.get(tableId)?.columns.find((c) => c.id === colId)?.name ?? "";
  const { ordered, deferred } = orderTables(project);
  // SQLite resolves foreign keys lazily, so every FK can stay inline.
  const inlineFk = (rel: SchemaRelationship) => dialect === "sqlite" || !deferred.has(rel.id);
  const lines: string[] = [];

  if (opts.includeComments) {
    lines.push(`-- ${project.name.replace(/[\r\n]+/g, " ")}`);
    lines.push(`-- Generated by SQL Studio for ${d.label}`);
    lines.push("");
  }

  if (opts.includeDropStatements) {
    for (const table of [...ordered].reverse()) {
      lines.push(
        d.features.ifExistsDrop
          ? `DROP TABLE IF EXISTS ${q(table.name)};`
          : `DROP TABLE ${q(table.name)};`,
      );
    }
    if (!d.features.ifExistsDrop)
      warnings.push(
        `${d.label} has no DROP TABLE IF EXISTS; the DROP statements fail when a table is missing.`,
      );
    lines.push("");
  }

  if (opts.ifNotExists && !d.features.ifNotExistsTable) {
    warnings.push(
      `${d.label} does not support CREATE TABLE IF NOT EXISTS; plain CREATE TABLE was generated.`,
    );
  }

  for (const table of ordered) {
    const pkColumns = table.columns.filter((c) => c.primaryKey);
    const defs: string[] = [];
    let pkInline = false;

    for (const column of table.columns) {
      let def = `  ${q(column.name)} ${columnType(column, dialect)}`;
      const type = column.type.toUpperCase();
      if (column.autoIncrement) {
        switch (d.autoIncrement) {
          case "identity-generated":
            if (type !== "SERIAL" && type !== "BIGSERIAL")
              def += " GENERATED BY DEFAULT AS IDENTITY";
            break;
          case "auto-increment":
            def += " AUTO_INCREMENT";
            if (!column.primaryKey && !column.unique)
              warnings.push(
                `MySQL requires ${table.name}.${column.name} (AUTO_INCREMENT) to be a key.`,
              );
            break;
          case "identity":
            def += " IDENTITY(1,1)";
            break;
          case "autoincrement":
            if (pkColumns.length === 1 && column.primaryKey && type === "INTEGER") {
              def += " PRIMARY KEY AUTOINCREMENT";
              pkInline = true;
            } else {
              warnings.push(
                `SQLite AUTOINCREMENT needs a single INTEGER PRIMARY KEY column; it was not applied to ${table.name}.${column.name}.`,
              );
            }
            break;
        }
      }
      if (!column.nullable || column.primaryKey) def += " NOT NULL";
      def += renderDefault(column, dialect);
      if (column.unique && !column.primaryKey) def += " UNIQUE";
      defs.push(def);
    }

    if (pkColumns.length && !pkInline) {
      defs.push(
        `  CONSTRAINT ${q(`pk_${table.name.replace(/\./g, "_")}`)} PRIMARY KEY (${pkColumns.map((c) => q(c.name)).join(", ")})`,
      );
    }
    for (const unique of table.uniques) {
      const cols = unique.columns
        .map((id) => table.columns.find((c) => c.id === id)?.name)
        .filter(Boolean) as string[];
      if (cols.length)
        defs.push(`  CONSTRAINT ${q(unique.name)} UNIQUE (${cols.map(q).join(", ")})`);
    }
    for (const check of table.checks) {
      defs.push(`  CONSTRAINT ${q(check.name)} CHECK (${check.expression})`);
    }
    for (const rel of project.relationships.filter(
      (r) => r.fromTable === table.id && inlineFk(r),
    )) {
      const target = tableById.get(rel.toTable);
      if (!target) continue;
      defs.push(
        `  CONSTRAINT ${q(rel.name)} FOREIGN KEY (${q(colName(rel.fromTable, rel.fromColumn))}) REFERENCES ${q(target.name)} (${q(colName(rel.toTable, rel.toColumn))})${referentialClause(rel, dialect, warnings)}`,
      );
    }

    const ifNotExists = opts.ifNotExists && d.features.ifNotExistsTable ? "IF NOT EXISTS " : "";
    lines.push(`CREATE TABLE ${ifNotExists}${q(table.name)} (`);
    lines.push(defs.join(",\n"));
    lines.push(");");
    lines.push("");

    for (const index of table.indexes) {
      const cols = index.columns
        .map((id) => table.columns.find((c) => c.id === id)?.name)
        .filter(Boolean) as string[];
      const ine = opts.ifNotExists && d.features.ifNotExistsIndex ? "IF NOT EXISTS " : "";
      lines.push(
        `CREATE ${index.unique ? "UNIQUE " : ""}INDEX ${ine}${q(index.name)} ON ${q(table.name)} (${cols.map(q).join(", ")});`,
      );
    }
    if (table.indexes.length) lines.push("");
  }

  const deferredRels = project.relationships.filter((r) => !inlineFk(r));
  for (const rel of deferredRels) {
    const from = tableById.get(rel.fromTable);
    const to = tableById.get(rel.toTable);
    if (!from || !to) continue;
    lines.push(
      `ALTER TABLE ${q(from.name)} ADD CONSTRAINT ${q(rel.name)} FOREIGN KEY (${q(colName(rel.fromTable, rel.fromColumn))}) REFERENCES ${q(to.name)} (${q(colName(rel.toTable, rel.toColumn))})${referentialClause(rel, dialect, warnings)};`,
    );
  }

  return {
    sql:
      lines
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim() + "\n",
    warnings: Array.from(new Set(warnings)),
    errors: [],
  };
}
