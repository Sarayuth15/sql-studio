import type { Metadata } from "next";
import { LearningWorkspace } from "@/features/learning/learning-workspace";

export const metadata: Metadata = { title: "Learning Center" };

export default function Page() {
  return <LearningWorkspace />;
}
