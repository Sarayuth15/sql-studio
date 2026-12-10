"use client";

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { listProjects } from "@/features/schema-designer/repository";
import { useEngineTables } from "@/features/playground/use-engine-tables";

export interface SourceTable {
  name: string;
  columns: { name: string; type: string }[];
}

export interface SchemaSource {
  id: string;
  label: string;
  tables: SourceTable[];
  /** Whether queries from this source can run in the in-browser engine */
  runnable: boolean;
}

/** Table metadata for the query builder: the playground database plus saved schema projects. */
export function useSchemaSources(): { sources: SchemaSource[]; loading: boolean } {
  const { tables, loading } = useEngineTables(true);
  const projects = useLiveQuery(() => listProjects().catch(() => []), []);

  const sources = useMemo<SchemaSource[]>(
    () => [
      {
        id: "playground",
        label: "Playground database (SQLite)",
        runnable: true,
        tables: tables.map((t) => ({
          name: t.name,
          columns: t.columns.map((c) => ({ name: c.name, type: c.type })),
        })),
      },
      ...(projects ?? []).map((p) => ({
        id: p.id,
        label: `Schema project: ${p.name}`,
        runnable: false,
        tables: p.tables.map((t) => ({
          name: t.name,
          columns: t.columns.map((c) => ({ name: c.name, type: c.type })),
        })),
      })),
    ],
    [tables, projects],
  );

  return { sources, loading };
}
