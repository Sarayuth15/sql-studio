import type { Metadata } from "next";
import { SnippetsWorkspace } from "@/features/snippets/snippets-workspace";

export const metadata: Metadata = { title: "Snippets" };

export default function Page() {
  return <SnippetsWorkspace />;
}
