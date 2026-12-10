"use client";

import { useEffect, useState } from "react";
import type { TableInfo } from "./engine";
import { listTables, useEngineState } from "./engine-store";

/**
 * Tables of the in-browser database, refreshed after every execution.
 * Pass `autoLoad` to start the engine if it is not running yet.
 */
export function useEngineTables(autoLoad = true): { tables: TableInfo[]; loading: boolean } {
  const { status, version } = useEngineState();
  const [state, setState] = useState<{ version: number; tables: TableInfo[] }>({
    version: -1,
    tables: [],
  });

  useEffect(() => {
    if (!autoLoad && status !== "ready") return;
    if (status === "error") return;
    let cancelled = false;
    listTables()
      .then((tables) => {
        if (!cancelled) setState({ version, tables });
      })
      .catch(() => {
        /* status bar shows engine errors */
      });
    return () => {
      cancelled = true;
    };
  }, [autoLoad, status, version]);

  return {
    tables: state.tables,
    loading: status === "loading" || (status !== "error" && state.version === -1),
  };
}
