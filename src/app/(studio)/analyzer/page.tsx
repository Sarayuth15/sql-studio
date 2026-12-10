import type { Metadata } from "next";
import { AnalyzerWorkspace } from "@/features/analyzer/analyzer-workspace";

export const metadata: Metadata = { title: "Query Analyzer" };

export default function Page() {
  return <AnalyzerWorkspace />;
}
