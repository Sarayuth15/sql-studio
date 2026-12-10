import { z } from "zod";
import { dialectSchema } from "./common";

export const tagSchema = z
  .string()
  .trim()
  .min(1)
  .max(32, "Tags must be 32 characters or fewer")
  .regex(/^[\p{L}\p{N}_\- ]+$/u, "Tags may contain letters, numbers, spaces, '-' and '_'");

export const snippetFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Title is required")
    .max(120, "Title must be 120 characters or fewer"),
  description: z
    .string()
    .trim()
    .max(500, "Description must be 500 characters or fewer")
    .default(""),
  sql: z.string().min(1, "SQL is required").max(1_000_000, "Snippets are limited to 1 MB"),
  dialect: dialectSchema,
  folderId: z.string().nullable().default(null),
  tags: z.array(tagSchema).max(20, "Use at most 20 tags").default([]),
  favorite: z.boolean().default(false),
});

export type SnippetFormValues = z.output<typeof snippetFormSchema>;

export const folderNameSchema = z
  .string()
  .trim()
  .min(1, "Folder name is required")
  .max(60, "Folder names are limited to 60 characters");

const exportedSnippet = snippetFormSchema.extend({
  id: z.string().min(1).max(100),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

const exportedFolder = z.object({
  id: z.string().min(1).max(100),
  name: folderNameSchema,
  createdAt: z.number().int().nonnegative(),
});

/** JSON file format for snippet import/export. */
export const snippetExportSchema = z.object({
  format: z.literal("sql-studio-snippets"),
  version: z.literal(1),
  exportedAt: z.string(),
  folders: z.array(exportedFolder).max(1000),
  snippets: z.array(exportedSnippet).max(10_000),
});

export type SnippetExport = z.infer<typeof snippetExportSchema>;
