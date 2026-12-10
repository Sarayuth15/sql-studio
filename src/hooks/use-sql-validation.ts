"use client";

import { useEffect, useState } from "react";
import { lexicalDiagnostics, validateSql } from "@/lib/sql/validator";
import type { Diagnostic, DialectId } from "@/types/sql";
import { useDebouncedValue } from "./use-debounced-value";

const PARSER_LIMIT = 200_000;

/** Debounced validation: lexical checks plus a parser pass for scripts up to 200 KB. */
export function useSqlValidation(sql: string, dialect: DialectId, enabled = true) {
  const debounced = useDebouncedValue(sql, 500);
  const [state, setState] = useState<{ key: string; diagnostics: Diagnostic[] }>({
    key: "",
    diagnostics: [],
  });
  const key = `${dialect}:${debounced}`;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const run = async () => {
      let diagnostics: Diagnostic[];
      if (debounced.length > PARSER_LIMIT) {
        diagnostics = [
          ...lexicalDiagnostics(debounced),
          {
            message:
              "Parser validation is skipped for scripts larger than 200 KB; only lexical checks ran.",
            severity: "info",
            line: 1,
            column: 1,
            source: "parser",
          },
        ];
      } else {
        diagnostics = (await validateSql(debounced, dialect)).diagnostics;
      }
      if (!cancelled) setState({ key, diagnostics });
    };
    run().catch(() => {
      if (!cancelled) setState({ key, diagnostics: [] });
    });
    return () => {
      cancelled = true;
    };
  }, [debounced, dialect, enabled, key]);

  return { diagnostics: state.diagnostics, checked: state.key === key };
}
