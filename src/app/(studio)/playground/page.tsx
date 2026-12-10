import type { Metadata } from "next";
import { PlaygroundWorkspace } from "@/features/playground/playground-workspace";

export const metadata: Metadata = { title: "Playground" };

export default function Page() {
  return <PlaygroundWorkspace />;
}
