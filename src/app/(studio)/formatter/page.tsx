import type { Metadata } from "next";
import { FormatterWorkspace } from "@/features/formatter/formatter-workspace";

export const metadata: Metadata = { title: "SQL Formatter" };

export default function Page() {
  return <FormatterWorkspace />;
}
