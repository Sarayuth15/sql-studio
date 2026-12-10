import type { Metadata } from "next";
import { QueryBuilderWorkspace } from "@/features/query-builder/query-builder-workspace";

export const metadata: Metadata = { title: "Query Builder" };

export default function Page() {
  return <QueryBuilderWorkspace />;
}
