"use client";

import { useState, useSyncExternalStore } from "react";
import { CheckCircle2, Circle, Eye, Lightbulb, Loader2, Play } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/common/copy-button";
import { ResultTable, ResultsView } from "@/components/common/results-view";
import { SqlCodeBlock } from "@/components/common/sql-code-block";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SqlEditor } from "@/features/editor/sql-editor";
import type { ExecutionResult } from "@/features/playground/engine";
import { executeIsolated } from "@/features/playground/engine-store";
import { cn, errorMessage } from "@/lib/utils";
import { checkAnswer, type AnswerVerdict } from "./check-answer";
import { LESSONS, type Lesson } from "./lessons";

const PROGRESS_KEY = "sql-studio.learning.completed";
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedSet: string[] = [];

function readProgress(): string[] {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (raw === cachedRaw) return cachedSet;
    cachedRaw = raw;
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cachedSet = Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    cachedSet = [];
  }
  return cachedSet;
}

function setCompleted(slug: string, done: boolean) {
  const next = new Set(readProgress());
  if (done) next.add(slug);
  else next.delete(slug);
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify([...next]));
  } catch {
    toast.error("Progress could not be saved because browser storage is unavailable.");
  }
  listeners.forEach((l) => l());
}

const EMPTY: string[] = [];
function useProgress(): string[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readProgress,
    () => EMPTY,
  );
}

function LessonView({ lesson, completed }: { lesson: Lesson; completed: boolean }) {
  const [exampleResult, setExampleResult] = useState<ExecutionResult | null>(null);
  const [running, setRunning] = useState<"example" | "attempt" | null>(null);
  const [attempt, setAttempt] = useState("-- Write your answer here\n");
  const [attemptResult, setAttemptResult] = useState<ExecutionResult | null>(null);
  const [verdict, setVerdict] = useState<AnswerVerdict | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);

  const runExample = async () => {
    setRunning("example");
    try {
      setExampleResult(await executeIsolated(lesson.exampleSql));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRunning(null);
    }
  };

  const check = async () => {
    setRunning("attempt");
    try {
      const [mine, expected] = await Promise.all([
        executeIsolated(attempt),
        executeIsolated(lesson.exercise.solution),
      ]);
      setAttemptResult(mine);
      const v = checkAnswer(mine, expected, lesson.exercise.solution);
      setVerdict(v);
      if (v.correct) setCompleted(lesson.slug, true);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRunning(null);
    }
  };

  return (
    <article className="flex min-w-0 flex-col gap-5" aria-labelledby="lesson-title">
      <header className="flex flex-wrap items-center gap-2">
        <h1 id="lesson-title" className="text-xl font-semibold">
          {lesson.title}
        </h1>
        <Badge variant="secondary">{lesson.level}</Badge>
        {completed && (
          <Badge variant="success">
            <CheckCircle2 /> Completed
          </Badge>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => setCompleted(lesson.slug, !completed)}
        >
          {completed ? "Mark as not done" : "Mark as done"}
        </Button>
      </header>

      <section
        className="flex max-w-3xl flex-col gap-3 text-sm leading-relaxed"
        aria-label="Explanation"
      >
        {lesson.explanation.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </section>

      <section className="flex flex-col gap-2" aria-label="Example">
        <div className="flex items-center gap-2">
          <h2 className="font-medium">Example</h2>
          <CopyButton
            text={lesson.exampleSql}
            size="icon-sm"
            variant="ghost"
            label="Copy example SQL"
          />
          <Button size="sm" onClick={runExample} disabled={running !== null}>
            {running === "example" ? <Loader2 className="animate-spin" /> : <Play />} Run example
          </Button>
        </div>
        <SqlCodeBlock sql={lesson.exampleSql} label="Example SQL" />
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <h3 className="text-muted-foreground text-xs font-semibold uppercase">
              Expected result
            </h3>
            <div className="max-h-64 overflow-auto rounded-md border">
              <ResultTable
                result={{
                  columns: lesson.expected.columns,
                  rows: lesson.expected.rows,
                  totalRows: lesson.expected.rows.length,
                  truncated: false,
                }}
              />
            </div>
          </div>
          {exampleResult && (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-muted-foreground text-xs font-semibold uppercase">Your run</h3>
              <div className="h-64 overflow-hidden rounded-md border">
                <ResultsView
                  result={{ ...exampleResult, results: exampleResult.results.slice(-1) }}
                  fileBase={`${lesson.slug}-example`}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2 rounded-lg border p-4" aria-label="Practice exercise">
        <h2 className="font-medium">Practice exercise</h2>
        <p className="text-sm">{lesson.exercise.prompt}</p>
        <div className="h-44 overflow-hidden rounded-md border">
          <SqlEditor
            path={`lesson-${lesson.slug}.sql`}
            value={attempt}
            onChange={setAttempt}
            dialect="sqlite"
            onRun={() => void check()}
            ariaLabel="Exercise answer"
            minimal
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={check} disabled={running !== null}>
            {running === "attempt" ? <Loader2 className="animate-spin" /> : <Play />} Run &amp;
            check
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowHint((v) => !v)}>
            <Lightbulb /> {showHint ? "Hide hint" : "Show hint"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowSolution((v) => !v)}>
            <Eye /> {showSolution ? "Hide solution" : "Show solution"}
          </Button>
        </div>
        {showHint && <p className="bg-muted rounded-md p-2 text-sm">{lesson.exercise.hint}</p>}
        {showSolution && <SqlCodeBlock sql={lesson.exercise.solution} label="Solution SQL" />}
        {verdict && (
          <Alert variant={verdict.correct ? "info" : "destructive"} role="status">
            {verdict.correct ? <CheckCircle2 className="text-success" /> : <Circle />}
            <AlertDescription className={cn(verdict.correct && "text-foreground")}>
              {verdict.message}
            </AlertDescription>
          </Alert>
        )}
        {attemptResult && (
          <div className="h-56 overflow-hidden rounded-md border">
            <ResultsView result={attemptResult} fileBase={`${lesson.slug}-answer`} />
          </div>
        )}
        <p className="text-muted-foreground text-xs">
          Exercises run on a fresh copy of the SQLite sample database each time, so changes never
          affect the Playground.
        </p>
      </section>
    </article>
  );
}

export function LearningWorkspace() {
  const [slug, setSlug] = useState(LESSONS[0].slug);
  const progress = useProgress();
  const lesson = LESSONS.find((l) => l.slug === slug) ?? LESSONS[0];

  return (
    <div className="flex flex-col gap-4 p-4 md:flex-row md:p-6">
      <aside className="shrink-0 md:w-60" aria-label="Lessons">
        <div className="md:hidden">
          <Label htmlFor="lesson-picker" className="mb-1.5">
            Lesson
          </Label>
          <Select value={slug} onValueChange={setSlug}>
            <SelectTrigger id="lesson-picker" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LESSONS.map((l, i) => (
                <SelectItem key={l.slug} value={l.slug}>
                  {i + 1}. {l.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="hidden md:block">
          <p className="text-muted-foreground px-2 pb-2 text-xs">
            {progress.filter((p) => LESSONS.some((l) => l.slug === p)).length} of {LESSONS.length}{" "}
            completed
          </p>
          <ol className="flex flex-col gap-0.5">
            {LESSONS.map((l, i) => (
              <li key={l.slug}>
                <button
                  type="button"
                  onClick={() => setSlug(l.slug)}
                  aria-current={l.slug === slug ? "true" : undefined}
                  className={cn(
                    "hover:bg-accent flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                    l.slug === slug && "bg-accent font-medium",
                  )}
                >
                  {progress.includes(l.slug) ? (
                    <CheckCircle2 className="text-success size-4 shrink-0" aria-label="Completed" />
                  ) : (
                    <Circle className="text-muted-foreground size-4 shrink-0" aria-hidden />
                  )}
                  <span className="truncate">
                    {i + 1}. {l.title}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <LessonView key={lesson.slug} lesson={lesson} completed={progress.includes(lesson.slug)} />
      </div>
    </div>
  );
}
