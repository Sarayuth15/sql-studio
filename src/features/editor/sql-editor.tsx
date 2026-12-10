"use client";

import dynamic from "next/dynamic";
import type { SqlEditorProps } from "./sql-editor-impl";

/** Monaco touches `window` on load, so it renders in the browser only. */
export const SqlEditor = dynamic<SqlEditorProps>(() => import("./sql-editor-impl"), {
  ssr: false,
  loading: () => <div className="text-muted-foreground p-4 text-sm">Loading editor…</div>,
});

export type { SqlEditorProps };
