import type { Metadata } from "next";
import { EditorWorkspace } from "@/features/editor/editor-workspace";

export const metadata: Metadata = { title: "SQL Editor" };

export default function EditorPage() {
  return <EditorWorkspace />;
}
