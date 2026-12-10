import type { Metadata } from "next";
import { GeneratorWorkspace } from "@/features/generator/generator-workspace";

export const metadata: Metadata = { title: "SQL Generator" };

export default function Page() {
  return <GeneratorWorkspace />;
}
