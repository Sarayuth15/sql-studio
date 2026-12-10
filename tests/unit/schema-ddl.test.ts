import { describe, expect, it } from "vitest";
import { generateDdl, validateProject } from "@/features/schema-designer/ddl";
import { exportProject, parseProjectImport } from "@/features/schema-designer/repository";
import { SAMPLE_PROJECTS } from "@/features/samples/sample-projects";
import type { SchemaProject } from "@/schemas/schema-project";
import { createTestEngine } from "./helpers/engine";

function project(): SchemaProject {
  return structuredClone(SAMPLE_PROJECTS.find((p) => p.id === "employee-management")!.project);
}

describe("generateDdl", () => {
  it("orders tables so referenced tables are created first", () => {
    const { sql, errors } = generateDdl(project(), { dialect: "postgresql" });
    expect(errors).toEqual([]);
    const order = ["departments", "employees", "projects", "employee_projects"].map((t) =>
      sql.indexOf(`CREATE TABLE ${t} (`),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(sql).toContain(
      "CONSTRAINT fk_employees_department FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE SET NULL",
    );
    expect(sql).toContain("CONSTRAINT pk_employee_projects PRIMARY KEY (employee_id, project_id)");
    expect(sql).toContain("CREATE INDEX idx_employees_department ON employees (department_id);");
    expect(sql).toContain("CONSTRAINT ck_employees_salary CHECK (salary > 0)");
  });

  it("uses ALTER TABLE for circular references outside SQLite", () => {
    const p = project();
    // departments.head_id -> employees.id creates a cycle with employees.department_id -> departments.id
    const departments = p.tables.find((t) => t.name === "departments")!;
    departments.columns.push({
      id: "head",
      name: "head_id",
      type: "INTEGER",
      length: "",
      nullable: true,
      primaryKey: false,
      unique: false,
      autoIncrement: false,
      default: { kind: "none", value: "" },
    });
    p.relationships.push({
      id: "cyc",
      name: "fk_departments_head",
      fromTable: departments.id,
      fromColumn: "head",
      toTable: p.tables.find((t) => t.name === "employees")!.id,
      toColumn: "employee-management:employees.id",
      onDelete: "NO ACTION",
      onUpdate: "NO ACTION",
    });
    const pg = generateDdl(p, { dialect: "postgresql" }).sql;
    expect(pg).toMatch(/ALTER TABLE \w+ ADD CONSTRAINT fk_\w+ FOREIGN KEY/);
    const sqlite = generateDdl(p, { dialect: "sqlite" }).sql;
    expect(sqlite).not.toContain("ALTER TABLE");
  });

  it("adds DROP statements in reverse dependency order", () => {
    const { sql } = generateDdl(project(), { dialect: "mysql", includeDropStatements: true });
    expect(sql.indexOf("DROP TABLE IF EXISTS employee_projects;")).toBeLessThan(
      sql.indexOf("DROP TABLE IF EXISTS departments;"),
    );
  });

  it("reports structural errors", () => {
    const p = project();
    p.tables[0].columns.push({ ...p.tables[0].columns[0], id: "dup" });
    const issues = validateProject(p);
    expect(
      issues.some((i) => i.severity === "error" && /more than one column/.test(i.message)),
    ).toBe(true);
    expect(generateDdl(p).sql).toBe("");
  });

  it("produces DDL that SQLite accepts for every sample project", async () => {
    const engine = await createTestEngine();
    for (const sample of SAMPLE_PROJECTS) {
      engine.loadEmptyDatabase();
      const { sql, errors } = generateDdl(sample.project, { dialect: "sqlite" });
      expect(errors, sample.id).toEqual([]);
      const created = engine.execute(sql);
      expect(created.error, sample.id).toBeNull();
      const inserted = engine.execute(sample.insertSql);
      expect(inserted.error, sample.id).toBeNull();
      for (const example of [...sample.selectExamples, ...sample.joinExamples]) {
        const result = engine.execute(example.sql);
        expect(result.error, `${sample.id}: ${example.title}`).toBeNull();
        expect(result.results[0].rows.length, `${sample.id}: ${example.title}`).toBeGreaterThan(0);
      }
    }
  });

  it("parses with the dialect parser for PostgreSQL, MySQL and SQL Server", async () => {
    const { validateSql } = await import("@/lib/sql/validator");
    for (const dialect of ["postgresql", "mysql", "sqlserver"] as const) {
      const sample = SAMPLE_PROJECTS[1];
      const { sql } = generateDdl(sample.project, { dialect, includeComments: false });
      const result = await validateSql(sql, dialect);
      expect(
        result.diagnostics.filter((d) => d.severity === "error"),
        dialect,
      ).toEqual([]);
    }
  });
});

describe("schema JSON import/export", () => {
  it("round-trips a project with new ids and consistent references", () => {
    const original = project();
    const imported = parseProjectImport(JSON.parse(JSON.stringify(exportProject(original))));
    expect(imported.id).not.toBe(original.id);
    expect(imported.tables.map((t) => t.name)).toEqual(original.tables.map((t) => t.name));
    for (const rel of imported.relationships) {
      const from = imported.tables.find((t) => t.id === rel.fromTable);
      expect(from?.columns.some((c) => c.id === rel.fromColumn)).toBe(true);
    }
    expect(generateDdl(imported).sql).toBe(generateDdl(original).sql);
  });

  it("rejects invalid files", () => {
    expect(() => parseProjectImport({ format: "other" })).toThrow(
      /not a valid SQL Studio schema file/,
    );
    const bad = exportProject(project());
    (bad.project.tables[0] as { name: string }).name = "bad name; DROP";
    expect(() => parseProjectImport(bad)).toThrow();
  });

  it("rejects default expressions that could inject statements", () => {
    const p = exportProject(project());
    p.project.tables[0].columns[1].default = { kind: "expression", value: "1); DROP TABLE x; --" };
    expect(() => parseProjectImport(p)).toThrow();
  });
});
