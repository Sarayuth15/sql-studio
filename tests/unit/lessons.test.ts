import { describe, expect, it } from "vitest";
import { LESSONS } from "@/features/learning/lessons";
import { createTestEngine } from "./helpers/engine";

const REQUIRED = [
  "Introduction to SQL",
  "SELECT",
  "WHERE",
  "ORDER BY",
  "GROUP BY",
  "JOIN",
  "Subqueries",
  "Aggregate Functions",
  "INSERT",
  "UPDATE",
  "DELETE",
  "CREATE TABLE",
  "Primary Keys",
  "Foreign Keys",
  "Indexes",
  "Transactions",
  "Database Normalization",
];

describe("Learning Center lessons", () => {
  it("covers every required topic with all lesson parts", () => {
    expect(LESSONS.map((l) => l.title)).toEqual(REQUIRED);
    for (const lesson of LESSONS) {
      expect(lesson.explanation.length, lesson.slug).toBeGreaterThan(0);
      expect(lesson.exampleSql, lesson.slug).toBeTruthy();
      expect(
        lesson.exercise.prompt && lesson.exercise.hint && lesson.exercise.solution,
        lesson.slug,
      ).toBeTruthy();
    }
  });

  it.each(LESSONS.map((l) => [l.slug, l] as const))(
    "example for %s produces the documented result",
    async (_slug, lesson) => {
      const engine = await createTestEngine();
      const result = engine.execute(lesson.exampleSql);
      expect(result.error).toBeNull();
      const last = result.results.at(-1)!;
      expect(last.columns).toEqual(lesson.expected.columns);
      expect(last.rows).toEqual(lesson.expected.rows);
    },
  );

  it.each(LESSONS.map((l) => [l.slug, l] as const))(
    "exercise solution for %s runs",
    async (_slug, lesson) => {
      const engine = await createTestEngine();
      const result = engine.execute(lesson.exercise.solution);
      expect(result.error).toBeNull();
      expect(result.results.length).toBeGreaterThan(0);
    },
  );
});
