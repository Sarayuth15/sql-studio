import { z } from "zod";
import { dialectSchema, sqlExpressionSchema } from "./common";

const name = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(128)
  .regex(
    /^[A-Za-z_][A-Za-z0-9_]*$/,
    "Use letters, digits and underscores; start with a letter or underscore",
  );

export const referentialActionSchema = z.enum([
  "NO ACTION",
  "RESTRICT",
  "CASCADE",
  "SET NULL",
  "SET DEFAULT",
]);

export const columnDefaultSchema = z
  .object({
    kind: z.enum(["none", "literal", "expression"]),
    value: z.string().max(500).default(""),
  })
  .refine((d) => d.kind !== "expression" || sqlExpressionSchema.safeParse(d.value).success, {
    message: "Default expressions cannot be empty or contain ';' or comments",
    path: ["value"],
  });

export const schemaColumnSchema = z.object({
  id: z.string().min(1),
  name,
  type: z.string().trim().min(1).max(64),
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
  default: columnDefaultSchema.default({ kind: "none", value: "" }),
});

export const schemaIndexSchema = z.object({
  id: z.string().min(1),
  name,
  columns: z.array(z.string()).min(1),
  unique: z.boolean().default(false),
});

export const schemaCheckSchema = z.object({
  id: z.string().min(1),
  name,
  expression: sqlExpressionSchema,
});

export const schemaTableSchema = z.object({
  id: z.string().min(1),
  name,
  columns: z.array(schemaColumnSchema),
  indexes: z.array(schemaIndexSchema).default([]),
  checks: z.array(schemaCheckSchema).default([]),
  /** Multi-column unique constraints */
  uniques: z
    .array(z.object({ id: z.string().min(1), name, columns: z.array(z.string()).min(1) }))
    .default([]),
  position: z.object({ x: z.number(), y: z.number() }).default({ x: 0, y: 0 }),
});

export const schemaRelationshipSchema = z.object({
  id: z.string().min(1),
  name,
  fromTable: z.string().min(1),
  fromColumn: z.string().min(1),
  toTable: z.string().min(1),
  toColumn: z.string().min(1),
  onDelete: referentialActionSchema.default("NO ACTION"),
  onUpdate: referentialActionSchema.default("NO ACTION"),
});

export const schemaProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, "Project name is required").max(120),
  dialect: dialectSchema,
  tables: z.array(schemaTableSchema),
  relationships: z.array(schemaRelationshipSchema),
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
});

/** File format used when exporting a schema project as JSON. */
export const schemaExportSchema = z.object({
  format: z.literal("sql-studio-schema"),
  version: z.literal(1),
  exportedAt: z.string(),
  project: schemaProjectSchema,
});

export type ReferentialAction = z.infer<typeof referentialActionSchema>;
export type SchemaColumn = z.infer<typeof schemaColumnSchema>;
export type SchemaIndex = z.infer<typeof schemaIndexSchema>;
export type SchemaCheck = z.infer<typeof schemaCheckSchema>;
export type SchemaTable = z.infer<typeof schemaTableSchema>;
export type SchemaRelationship = z.infer<typeof schemaRelationshipSchema>;
export type SchemaProject = z.infer<typeof schemaProjectSchema>;
export type SchemaExport = z.infer<typeof schemaExportSchema>;
