import { z } from "zod";
import { CONDITION_OPERATORS } from "@/lib/sql/conditions";
import {
  identifierListSchema,
  identifierSchema,
  optionalIdentifierSchema,
  qualifiedIdentifierSchema,
  sqlExpressionSchema,
} from "./common";

const quoteMode = z.enum(["auto", "always"]).default("auto");
const referentialAction = z.enum(["NO ACTION", "RESTRICT", "CASCADE", "SET NULL", "SET DEFAULT"]);
const charsetName = z
  .string()
  .trim()
  .max(64)
  .regex(/^[A-Za-z0-9_]*$/, "Letters, digits and underscores only");

const conditionRow = z
  .object({
    column: qualifiedIdentifierSchema,
    operator: z.enum(CONDITION_OPERATORS),
    value: z.string().max(1000).default(""),
    value2: z.string().max(1000).default(""),
  })
  .superRefine((row, ctx) => {
    const needsValue = row.operator !== "IS NULL" && row.operator !== "IS NOT NULL";
    if (needsValue && row.value.trim() === "")
      ctx.addIssue({ code: "custom", message: "Enter a value", path: ["value"] });
    if (row.operator === "BETWEEN" && row.value2.trim() === "")
      ctx.addIssue({ code: "custom", message: "Enter the upper bound", path: ["value2"] });
  });

export const columnDefinitionSchema = z
  .object({
    name: identifierSchema,
    type: z.string().trim().min(1, "Choose a type").max(64),
    length: z
      .string()
      .trim()
      .max(20)
      .regex(/^(\d+(\s*,\s*\d+)?|MAX|max)?$/, "Use a number, 'p,s' or MAX")
      .default(""),
    nullable: z.boolean().default(true),
    primaryKey: z.boolean().default(false),
    unique: z.boolean().default(false),
    autoIncrement: z.boolean().default(false),
    defaultValue: z.string().max(500).default(""),
    defaultIsExpression: z.boolean().default(false),
  })
  .refine(
    (c) =>
      !c.defaultIsExpression ||
      c.defaultValue.trim() === "" ||
      sqlExpressionSchema.safeParse(c.defaultValue).success,
    {
      message: "Default expressions cannot contain ';' or comments",
      path: ["defaultValue"],
    },
  );

export const createDatabaseSchema = z.object({
  name: identifierSchema,
  ifNotExists: z.boolean().default(false),
  charset: charsetName.default(""),
  collation: charsetName.default(""),
  quoteMode,
});

export const dropDatabaseSchema = z.object({
  name: identifierSchema,
  ifExists: z.boolean().default(true),
  quoteMode,
});

export const createTableSchema = z
  .object({
    table: qualifiedIdentifierSchema,
    ifNotExists: z.boolean().default(false),
    columns: z.array(columnDefinitionSchema).min(1, "Add at least one column"),
    quoteMode,
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.columns.forEach((c, i) => {
      const key = c.name.toLowerCase();
      if (seen.has(key))
        ctx.addIssue({
          code: "custom",
          message: "Duplicate column name",
          path: ["columns", i, "name"],
        });
      seen.add(key);
    });
  });

export const ALTER_OPERATIONS = [
  "add-column",
  "drop-column",
  "rename-column",
  "alter-type",
  "rename-table",
  "set-default",
  "drop-default",
] as const;

export const alterTableSchema = z
  .object({
    table: qualifiedIdentifierSchema,
    operation: z.enum(ALTER_OPERATIONS),
    column: optionalIdentifierSchema.default(""),
    newName: optionalIdentifierSchema.default(""),
    type: z.string().trim().max(64).default(""),
    length: z
      .string()
      .trim()
      .max(20)
      .regex(/^(\d+(\s*,\s*\d+)?|MAX|max)?$/, "Use a number, 'p,s' or MAX")
      .default(""),
    nullable: z.boolean().default(true),
    defaultValue: z.string().max(500).default(""),
    defaultIsExpression: z.boolean().default(false),
    quoteMode,
  })
  .superRefine((v, ctx) => {
    const needColumn = v.operation !== "rename-table";
    const needNewName = v.operation === "rename-column" || v.operation === "rename-table";
    const needType = v.operation === "add-column" || v.operation === "alter-type";
    if (needColumn && !v.column)
      ctx.addIssue({ code: "custom", message: "Column is required", path: ["column"] });
    if (needNewName && !v.newName)
      ctx.addIssue({ code: "custom", message: "New name is required", path: ["newName"] });
    if (needType && !v.type)
      ctx.addIssue({ code: "custom", message: "Type is required", path: ["type"] });
    if (v.operation === "set-default" && v.defaultValue.trim() === "")
      ctx.addIssue({
        code: "custom",
        message: "Default value is required",
        path: ["defaultValue"],
      });
    if (
      v.defaultIsExpression &&
      v.defaultValue.trim() &&
      !sqlExpressionSchema.safeParse(v.defaultValue).success
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Default expressions cannot contain ';' or comments",
        path: ["defaultValue"],
      });
    }
  });

export const dropTableSchema = z.object({
  table: qualifiedIdentifierSchema,
  ifExists: z.boolean().default(true),
  cascade: z.boolean().default(false),
  quoteMode,
});

export const truncateTableSchema = z.object({
  table: qualifiedIdentifierSchema,
  restartIdentity: z.boolean().default(false),
  cascade: z.boolean().default(false),
  quoteMode,
});

export const selectSchema = z.object({
  table: qualifiedIdentifierSchema,
  columns: z
    .string()
    .trim()
    .max(2000)
    .default("")
    .refine(
      (v) =>
        v === "" ||
        v === "*" ||
        v.split(",").every((c) => qualifiedIdentifierSchema.safeParse(c.trim()).success),
      "Use comma separated column names, or leave empty for *",
    ),
  distinct: z.boolean().default(false),
  conditions: z.array(conditionRow).default([]),
  combinator: z.enum(["AND", "OR"]).default("AND"),
  orderBy: optionalIdentifierSchema.default(""),
  orderDirection: z.enum(["ASC", "DESC"]).default("ASC"),
  limit: z.union([z.literal(""), z.coerce.number().int().min(0).max(1_000_000_000)]).default(""),
  quoteMode,
});

export const insertSchema = z.object({
  table: qualifiedIdentifierSchema,
  columns: identifierListSchema,
  rows: z
    .array(z.object({ values: z.string().trim().min(1, "Enter values").max(10_000) }))
    .min(1, "Add at least one row"),
  quoteMode,
});

export const updateSchema = z
  .object({
    table: qualifiedIdentifierSchema,
    assignments: z
      .array(
        z.object({
          column: identifierSchema,
          value: z.string().max(1000),
          isExpression: z.boolean().default(false),
        }),
      )
      .min(1, "Add at least one column to update"),
    conditions: z.array(conditionRow).default([]),
    allowAllRows: z.boolean().default(false),
    quoteMode,
  })
  .superRefine((v, ctx) => {
    if (v.conditions.length === 0 && !v.allowAllRows) {
      ctx.addIssue({
        code: "custom",
        message: "Add a WHERE condition, or confirm that every row should be updated",
        path: ["allowAllRows"],
      });
    }
    v.assignments.forEach((a, i) => {
      if (a.isExpression && !sqlExpressionSchema.safeParse(a.value).success) {
        ctx.addIssue({
          code: "custom",
          message: "Expressions cannot be empty or contain ';' or comments",
          path: ["assignments", i, "value"],
        });
      }
    });
  });

export const deleteSchema = z
  .object({
    table: qualifiedIdentifierSchema,
    conditions: z.array(conditionRow).default([]),
    allowAllRows: z.boolean().default(false),
    quoteMode,
  })
  .superRefine((v, ctx) => {
    if (v.conditions.length === 0 && !v.allowAllRows) {
      ctx.addIssue({
        code: "custom",
        message: "Add a WHERE condition, or confirm that every row should be deleted",
        path: ["allowAllRows"],
      });
    }
  });

export const primaryKeySchema = z.object({
  table: qualifiedIdentifierSchema,
  constraintName: identifierSchema,
  columns: identifierListSchema,
  quoteMode,
});

export const foreignKeySchema = z.object({
  table: qualifiedIdentifierSchema,
  constraintName: identifierSchema,
  columns: identifierListSchema,
  refTable: qualifiedIdentifierSchema,
  refColumns: identifierListSchema,
  onDelete: referentialAction.default("NO ACTION"),
  onUpdate: referentialAction.default("NO ACTION"),
  quoteMode,
});

export const uniqueSchema = z.object({
  table: qualifiedIdentifierSchema,
  constraintName: identifierSchema,
  columns: identifierListSchema,
  quoteMode,
});

export const indexSchema = z.object({
  table: qualifiedIdentifierSchema,
  indexName: identifierSchema,
  columns: identifierListSchema,
  unique: z.boolean().default(false),
  ifNotExists: z.boolean().default(false),
  quoteMode,
});

export const checkSchema = z.object({
  table: qualifiedIdentifierSchema,
  constraintName: identifierSchema,
  expression: sqlExpressionSchema,
  quoteMode,
});

export const notNullSchema = z.object({
  table: qualifiedIdentifierSchema,
  column: identifierSchema,
  action: z.enum(["set", "drop"]).default("set"),
  type: z.string().trim().max(64).default(""),
  length: z
    .string()
    .trim()
    .max(20)
    .regex(/^(\d+(\s*,\s*\d+)?|MAX|max)?$/, "Use a number, 'p,s' or MAX")
    .default(""),
  quoteMode,
});

export type CreateDatabaseInput = z.output<typeof createDatabaseSchema>;
export type DropDatabaseInput = z.output<typeof dropDatabaseSchema>;
export type ColumnDefinitionInput = z.output<typeof columnDefinitionSchema>;
export type CreateTableInput = z.output<typeof createTableSchema>;
export type AlterTableInput = z.output<typeof alterTableSchema>;
export type DropTableInput = z.output<typeof dropTableSchema>;
export type TruncateTableInput = z.output<typeof truncateTableSchema>;
export type SelectInput = z.output<typeof selectSchema>;
export type InsertInput = z.output<typeof insertSchema>;
export type UpdateInput = z.output<typeof updateSchema>;
export type DeleteInput = z.output<typeof deleteSchema>;
export type PrimaryKeyInput = z.output<typeof primaryKeySchema>;
export type ForeignKeyInput = z.output<typeof foreignKeySchema>;
export type UniqueInput = z.output<typeof uniqueSchema>;
export type IndexInput = z.output<typeof indexSchema>;
export type CheckInput = z.output<typeof checkSchema>;
export type NotNullInput = z.output<typeof notNullSchema>;
