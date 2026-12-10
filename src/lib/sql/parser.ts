import { getDialect } from "@/config/dialects";
import type { DialectId } from "@/types/sql";

/**
 * Lazy wrapper around node-sql-parser. Each dialect build is loaded on demand so
 * pages that never analyze SQL do not download the parser.
 *
 * node-sql-parser understands a large but incomplete subset of every dialect.
 * A parse failure therefore means "this parser could not read it", not
 * "the SQL is invalid".
 */

interface ParserInstance {
  parse(
    sql: string,
    opt?: { database?: string },
  ): { ast: unknown; tableList: string[]; columnList: string[] };
}

type ParserBuild = "postgresql" | "mysql" | "transactsql" | "sqlite";

const cache = new Map<ParserBuild, Promise<ParserInstance>>();

async function loadBuild(build: ParserBuild): Promise<ParserInstance> {
  let mod: { Parser: new () => ParserInstance };
  switch (build) {
    case "postgresql":
      mod = (await import("node-sql-parser/build/postgresql")) as unknown as typeof mod;
      break;
    case "mysql":
      mod = (await import("node-sql-parser/build/mysql")) as unknown as typeof mod;
      break;
    case "transactsql":
      mod = (await import("node-sql-parser/build/transactsql")) as unknown as typeof mod;
      break;
    case "sqlite":
      mod = (await import("node-sql-parser/build/sqlite")) as unknown as typeof mod;
      break;
  }
  const ParserCtor =
    mod.Parser ??
    (mod as unknown as { default: { Parser: new () => ParserInstance } }).default.Parser;
  return new ParserCtor();
}

function getParser(build: ParserBuild): Promise<ParserInstance> {
  let promise = cache.get(build);
  if (!promise) {
    promise = loadBuild(build);
    cache.set(build, promise);
    promise.catch(() => cache.delete(build));
  }
  return promise;
}

export interface ParsedTableRef {
  operation: string;
  schema: string | null;
  table: string;
}

export interface ParsedColumnRef {
  operation: string;
  table: string | null;
  column: string;
}

export type ParseOutcome =
  | {
      ok: true;
      ast: unknown;
      tables: ParsedTableRef[];
      columns: ParsedColumnRef[];
    }
  | {
      ok: false;
      reason: "unsupported-dialect" | "syntax";
      message: string;
      line?: number;
      column?: number;
    };

function parseRef(ref: string): [string, string | null, string] {
  const [operation = "", middle = "null", last = ""] = ref.split("::");
  return [operation, middle === "null" ? null : middle, last];
}

export function hasParser(dialect: DialectId): boolean {
  return getDialect(dialect).parser !== null;
}

export async function parseSql(sql: string, dialect: DialectId): Promise<ParseOutcome> {
  const config = getDialect(dialect).parser;
  if (!config) {
    return {
      ok: false,
      reason: "unsupported-dialect",
      message: `No parser is bundled for ${getDialect(dialect).label}.`,
    };
  }
  const parser = await getParser(config.build);
  try {
    const result = parser.parse(sql, { database: config.database });
    const tables = result.tableList.map((ref) => {
      const [operation, schema, table] = parseRef(ref);
      return { operation, schema, table };
    });
    const columns = result.columnList
      .map((ref) => {
        const [operation, table, column] = parseRef(ref);
        return { operation, table, column };
      })
      .filter((c) => c.column !== "" && c.column !== "(.*)");
    return { ok: true, ast: result.ast, tables, columns };
  } catch (error) {
    const err = error as {
      message?: string;
      location?: { start?: { line?: number; column?: number } };
    };
    return {
      ok: false,
      reason: "syntax",
      message: err.message ?? String(error),
      line: err.location?.start?.line,
      column: err.location?.start?.column,
    };
  }
}
