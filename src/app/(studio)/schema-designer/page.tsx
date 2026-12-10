import type { Metadata } from "next";
import { SchemaDesignerWorkspace } from "@/features/schema-designer/schema-designer-workspace";

export const metadata: Metadata = { title: "Schema Designer" };

export default function Page() {
  return <SchemaDesignerWorkspace />;
}
