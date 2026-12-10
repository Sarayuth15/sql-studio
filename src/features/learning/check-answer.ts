import type { ExecutionResult } from "@/features/playground/engine";

export type AnswerVerdict =
  { correct: true; message: string } | { correct: false; message: string };

function normalize(value: unknown): unknown {
  if (typeof value === "number") return Math.round(value * 1e6) / 1e6;
  return value;
}

/**
 * Compare the learner's result with the solution's result (last result set of each).
 * Column names may differ in case; row order matters only when the solution sorts.
 */
export function checkAnswer(
  attempt: ExecutionResult,
  solution: ExecutionResult,
  solutionSql: string,
): AnswerVerdict {
  if (!attempt.ok) return { correct: false, message: `Your query failed: ${attempt.error}` };
  const mine = attempt.results.at(-1);
  const expected = solution.results.at(-1);
  if (!expected)
    return { correct: false, message: "The solution produced no result set to compare with." };
  if (!mine)
    return {
      correct: false,
      message: "Your SQL did not return any rows to check. End it with a SELECT.",
    };
  const cols = (c: string[]) => c.map((x) => x.toLowerCase());
  if (cols(mine.columns).join("|") !== cols(expected.columns).join("|")) {
    return {
      correct: false,
      message: `Expected columns: ${expected.columns.join(", ")}. You returned: ${mine.columns.join(", ") || "none"}.`,
    };
  }
  const serialize = (rows: unknown[][]) => rows.map((r) => JSON.stringify(r.map(normalize)));
  const ordered = /\border\s+by\b/i.test(solutionSql);
  const a = serialize(mine.rows);
  const b = serialize(expected.rows);
  if (!ordered) {
    a.sort();
    b.sort();
  }
  if (a.length !== b.length)
    return { correct: false, message: `Expected ${b.length} row(s) but got ${a.length}.` };
  const same = a.every((row, i) => row === b[i]);
  if (!same)
    return {
      correct: false,
      message: ordered
        ? "The rows or their order differ from the expected result."
        : "The rows differ from the expected result.",
    };
  return { correct: true, message: "Correct! Your result matches the expected output." };
}
