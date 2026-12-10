"use client";

import { generateDdl } from "@/features/schema-designer/ddl";
import { executeSql, resetDatabase } from "@/features/playground/engine-store";
import type { ExecutionResult } from "@/features/playground/engine";
import type { DialectId } from "@/types/sql";
import { sampleProjectScript, type SampleProject } from "./sample-projects";

/** Replace the in-browser database with an empty one and load the sample project's tables and data. */
export async function loadSampleIntoPlayground(sample: SampleProject): Promise<ExecutionResult> {
  const { sql, errors } = generateDdl(sample.project, {
    dialect: "sqlite",
    includeComments: false,
  });
  if (errors.length) throw new Error(errors.join(" "));
  await resetDatabase("empty");
  return executeSql(`${sql}\n${sample.insertSql}`);
}

/** Full script (DDL for the dialect + data + example queries) for the SQL Editor. */
export function sampleScriptFor(sample: SampleProject, dialect: DialectId): string {
  const { sql } = generateDdl(sample.project, { dialect });
  return sampleProjectScript(sample, sql);
}
