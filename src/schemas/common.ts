import { z } from "zod";
import { DIALECT_IDS } from "@/types/sql";

export const dialectSchema = z.enum(DIALECT_IDS);

/** A plain SQL identifier: letters, digits and underscores, not starting with a digit. */
export const identifierSchema = z
  .string()
  .trim()
  .min(1, "Required")
  .max(128, "Must be 128 characters or fewer")
  .regex(
    /^[A-Za-z_][A-Za-z0-9_]*$/,
    "Use letters, digits and underscores; start with a letter or underscore",
  );

/** An identifier that may be schema-qualified, e.g. sales.orders */
export const qualifiedIdentifierSchema = z
  .string()
  .trim()
  .min(1, "Required")
  .max(255, "Too long")
  .regex(
    /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/,
    "Use name or schema.name with letters, digits and underscores",
  );

export const optionalIdentifierSchema = z
  .string()
  .trim()
  .max(128, "Must be 128 characters or fewer")
  .regex(/^([A-Za-z_][A-Za-z0-9_]*)?$/, "Use letters, digits and underscores");

/** Comma separated identifier list -> string[] */
export const identifierListSchema = z
  .string()
  .trim()
  .min(1, "Enter at least one column")
  .transform((value) =>
    value
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
  )
  .pipe(z.array(identifierSchema).min(1, "Enter at least one column"));

/**
 * SQL expressions typed by the user (CHECK expressions, DEFAULT expressions).
 * They are inserted as-is, so block statement separators and comments that
 * could smuggle a second statement into generated DDL.
 */
export const sqlExpressionSchema = z
  .string()
  .trim()
  .min(1, "Required")
  .max(1000, "Expression is too long")
  .refine((v) => !v.includes(";"), "Expressions cannot contain ';'")
  .refine((v) => !v.includes("--") && !v.includes("/*"), "Expressions cannot contain comments");
