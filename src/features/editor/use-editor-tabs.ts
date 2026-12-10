"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { toast } from "sonner";
import { createId, type EditorTabRecord } from "@/lib/db";
import { errorMessage } from "@/lib/utils";
import type { DialectId } from "@/types/sql";
import * as repo from "./tabs-repository";

export const WELCOME_SQL = `-- Welcome to SQL Studio
-- Press Ctrl+Enter (Cmd+Enter on macOS) to run against the in-browser SQLite sample database.
-- Shift+Alt+F formats, Ctrl+S saves the tab as a snippet.

SELECT c.name, COUNT(o.id) AS orders
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY orders DESC;
`;

type LiveState =
  { ok: true; tabs: EditorTabRecord[]; activeId: string | null } | { ok: false; error: string };

/**
 * Editor tabs persisted in IndexedDB. If storage is unavailable the tabs live in
 * memory for the session. Typing goes into a local draft first and is saved
 * after a short pause, so database round-trips never overwrite what you type.
 */
export function useEditorTabs(defaultDialect: DialectId) {
  const live = useLiveQuery<LiveState>(async () => {
    try {
      const [tabs, activeId] = await Promise.all([repo.listTabs(), repo.getActiveTabId()]);
      return { ok: true, tabs, activeId };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, []);

  const memory = live !== undefined && !live.ok;
  const [memTabs, setMemTabs] = useState<EditorTabRecord[]>([]);
  const [memActive, setMemActive] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const seeded = useRef(false);

  // Seed a first tab (persistent or in-memory).
  useEffect(() => {
    if (live === undefined || seeded.current) return;
    if (live.ok && live.tabs.length > 0) {
      seeded.current = true;
      return;
    }
    seeded.current = true;
    if (live.ok) {
      repo
        .createTab({ title: "Welcome", sql: WELCOME_SQL, dialect: "sqlite" })
        .catch((e) => toast.error(errorMessage(e)));
    } else {
      const tab: EditorTabRecord = {
        id: createId(),
        title: "Welcome",
        sql: WELCOME_SQL,
        dialect: "sqlite",
        order: 1,
        updatedAt: Date.now(),
      };
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time fallback when storage is unavailable
      setMemTabs([tab]);
      setMemActive(tab.id);
    }
  }, [live]);

  useEffect(() => {
    const pending = timers.current;
    return () => Object.values(pending).forEach(clearTimeout);
  }, []);

  const tabs = useMemo(() => {
    const baseTabs = memory ? memTabs : live?.ok ? live.tabs : [];
    return baseTabs.map((t) => (drafts[t.id] !== undefined ? { ...t, sql: drafts[t.id] } : t));
  }, [memory, memTabs, live, drafts]);
  const storedActive = memory ? memActive : live?.ok ? live.activeId : null;
  const activeId = tabs.some((t) => t.id === storedActive) ? storedActive : (tabs[0]?.id ?? null);
  const activeTab = tabs.find((t) => t.id === activeId) ?? null;

  const report = (e: unknown) => toast.error(errorMessage(e));

  const setActive = useCallback(
    (id: string) => {
      if (memory) setMemActive(id);
      else repo.setActiveTabId(id).catch(report);
    },
    [memory],
  );

  const addTab = useCallback(
    (input?: { title?: string; sql?: string; dialect?: DialectId }) => {
      const dialect = input?.dialect ?? defaultDialect;
      if (memory) {
        const tab: EditorTabRecord = {
          id: createId(),
          title: input?.title || `Query ${memTabs.length + 1}`,
          sql: input?.sql ?? "",
          dialect,
          order: memTabs.length + 1,
          updatedAt: Date.now(),
        };
        setMemTabs((t) => [...t, tab]);
        setMemActive(tab.id);
        return;
      }
      repo.createTab({ ...input, dialect }).catch(report);
    },
    [defaultDialect, memory, memTabs.length],
  );

  const closeTab = useCallback(
    (id: string) => {
      clearTimeout(timers.current[id]);
      setDrafts(({ [id]: _removed, ...rest }) => rest);
      if (memory) {
        const index = memTabs.findIndex((t) => t.id === id);
        const next = memTabs.filter((t) => t.id !== id);
        setMemTabs(next);
        setMemActive(next[Math.min(index, next.length - 1)]?.id ?? null);
        return;
      }
      repo.closeTab(id).catch(report);
    },
    [memory, memTabs],
  );

  const updateMeta = useCallback(
    (id: string, changes: { title?: string; dialect?: DialectId }) => {
      if (memory) setMemTabs((list) => list.map((t) => (t.id === id ? { ...t, ...changes } : t)));
      else repo.updateTab(id, changes).catch(report);
    },
    [memory],
  );

  const setSql = useCallback(
    (id: string, sql: string) => {
      setDrafts((d) => ({ ...d, [id]: sql }));
      if (memory) {
        setMemTabs((list) => list.map((t) => (t.id === id ? { ...t, sql } : t)));
        return;
      }
      clearTimeout(timers.current[id]);
      timers.current[id] = setTimeout(() => {
        repo.updateTab(id, { sql }).catch(report);
      }, 400);
    },
    [memory],
  );

  return {
    loading: live === undefined,
    memory,
    storageError: live && !live.ok ? live.error : null,
    tabs,
    activeTab,
    setActive,
    addTab,
    closeTab,
    updateMeta,
    setSql,
  };
}
