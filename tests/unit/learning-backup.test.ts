import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkAnswer } from "@/features/learning/check-answer";
import { LESSONS } from "@/features/learning/lessons";
import { createSnippet, createFolder } from "@/features/snippets/repository";
import { createBackup, restoreBackup } from "@/lib/backup";
import { SqlStudioDatabase, clearAllData, setDbForTesting } from "@/lib/db";
import { createTestEngine } from "./helpers/engine";

describe("checkAnswer", () => {
  it("accepts equivalent answers and rejects wrong ones", async () => {
    const engine = await createTestEngine();
    const lesson = LESSONS.find((l) => l.slug === "where")!;
    const solution = engine.execute(lesson.exercise.solution);
    expect(
      checkAnswer(
        engine.execute(
          "select FIRST_NAME, salary from employees where salary > 3000 order by salary desc",
        ),
        solution,
        lesson.exercise.solution,
      ).correct,
    ).toBe(true);
    expect(
      checkAnswer(
        engine.execute(
          "SELECT first_name, salary FROM employees WHERE salary > 3000 ORDER BY salary",
        ),
        solution,
        lesson.exercise.solution,
      ).correct,
    ).toBe(false);
    expect(
      checkAnswer(
        engine.execute("SELECT first_name FROM employees"),
        solution,
        lesson.exercise.solution,
      ).message,
    ).toMatch(/Expected columns/);
    expect(
      checkAnswer(engine.execute("SELEC nope"), solution, lesson.exercise.solution).message,
    ).toMatch(/failed/);
  });

  it("ignores row order when the solution has no ORDER BY", async () => {
    const engine = await createTestEngine();
    const sql = "SELECT id FROM products WHERE stock > 30";
    expect(
      checkAnswer(engine.execute(`${sql} ORDER BY id DESC`), engine.execute(sql), sql).correct,
    ).toBe(true);
  });
});

describe("full backup", () => {
  let db: SqlStudioDatabase;
  beforeEach(() => {
    db = new SqlStudioDatabase(`backup-${Math.random()}`);
    setDbForTesting(db);
  });
  afterEach(async () => {
    await db.delete();
    setDbForTesting(null);
  });

  it("exports, clears and restores local data", async () => {
    const folder = await createFolder("Saved");
    await createSnippet({
      title: "Keep me",
      sql: "SELECT 1",
      dialect: "mysql",
      folderId: folder.id,
    });
    const backup = JSON.parse(JSON.stringify(await createBackup()));
    await clearAllData();
    expect(await db.snippets.count()).toBe(0);
    const summary = await restoreBackup(backup);
    expect(summary.snippets).toBe(1);
    const [snippet] = await db.snippets.toArray();
    expect(snippet.title).toBe("Keep me");
    expect(snippet.folderId).toBe(folder.id);
  });

  it("rejects files that are not backups", async () => {
    await expect(restoreBackup({ format: "sql-studio-snippets" })).rejects.toThrow(
      /not a valid SQL Studio backup/,
    );
  });
});
