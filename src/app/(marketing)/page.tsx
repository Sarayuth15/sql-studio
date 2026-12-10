import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Code2,
  Database,
  FileCode2,
  FlaskConical,
  Lock,
  ScanSearch,
  Sparkles,
  TableProperties,
  Wand2,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SqlCodeBlock } from "@/components/common/sql-code-block";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "SQL Studio — Professional SQL Developer Toolkit" };

const FEATURES = [
  {
    icon: Code2,
    title: "SQL Editor",
    text: "Monaco editor with tabs, autocomplete, folding, find & replace and live validation.",
  },
  {
    icon: FlaskConical,
    title: "Playground",
    text: "Run SQL on a real SQLite engine compiled to WebAssembly, with sample data.",
  },
  {
    icon: Wand2,
    title: "Formatter",
    text: "Format or minify SQL with configurable indentation, case, line breaks and commas.",
  },
  {
    icon: Boxes,
    title: "Query Builder",
    text: "Build SELECT queries visually with joins, grouping, HAVING and pagination.",
  },
  {
    icon: Sparkles,
    title: "SQL Generator",
    text: "Validated forms for DDL, DML and constraints in each supported dialect.",
  },
  {
    icon: TableProperties,
    title: "Schema Designer",
    text: "Design tables and relationships, see a diagram, export DDL and JSON.",
  },
  {
    icon: ScanSearch,
    title: "Query Analyzer",
    text: "Spot SELECT *, missing WHERE, NULL comparisons and other risky patterns.",
  },
  {
    icon: FileCode2,
    title: "Snippets",
    text: "Save SQL with folders, tags and favorites. Import and export as JSON.",
  },
  {
    icon: BookOpen,
    title: "Learning Center",
    text: "17 hands-on lessons with runnable examples and checked exercises.",
  },
];

const EXAMPLE = `SELECT d.name AS department,
       COUNT(e.id) AS employees,
       ROUND(AVG(e.salary), 2) AS avg_salary
FROM departments AS d
LEFT JOIN employees AS e ON e.department_id = d.id
GROUP BY d.name
ORDER BY employees DESC;`;

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <span className="flex items-center gap-2 font-semibold">
          <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md">
            <Database className="size-4" aria-hidden />
          </span>
          SQL Studio
        </span>
        <nav className="flex items-center gap-1 text-sm">
          <Link href="/learning" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Learn
          </Link>
          <Link href="/about" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            About
          </Link>
          <Link href="/dashboard" className={buttonVariants({ size: "sm" })}>
            Open app
          </Link>
        </nav>
      </header>

      <main id="main">
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:py-20 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <p className="text-muted-foreground w-fit rounded-full border px-3 py-1 text-xs">
              PostgreSQL · MySQL · SQL Server · SQLite · Standard SQL
            </p>
            <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
              The SQL toolkit that lives in your browser.
            </h1>
            <p className="text-muted-foreground max-w-xl text-lg">
              Write, format, validate, analyze and run SQL in one professional workspace. No
              database server, no account, and your SQL never leaves this device.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/editor" className={cn(buttonVariants({ size: "lg" }))}>
                Open the SQL Editor <ArrowRight />
              </Link>
              <Link
                href="/playground"
                className={buttonVariants({ size: "lg", variant: "outline" })}
              >
                Try the Playground
              </Link>
            </div>
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <Lock className="size-4" aria-hidden /> Runs entirely client-side. Saved work stays in
              this browser.
            </p>
          </div>
          <div className="bg-card overflow-hidden rounded-xl border shadow-sm">
            <div className="flex items-center gap-1.5 border-b px-3 py-2">
              <span className="bg-destructive/60 size-2.5 rounded-full" />
              <span className="bg-warning/70 size-2.5 rounded-full" />
              <span className="bg-success/70 size-2.5 rounded-full" />
              <span className="text-muted-foreground ml-2 text-xs">department-report.sql</span>
            </div>
            <SqlCodeBlock
              sql={EXAMPLE}
              className="rounded-none border-0 bg-transparent p-4"
              label="Example query"
            />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20" aria-labelledby="features-heading">
          <h2 id="features-heading" className="mb-6 text-2xl font-semibold">
            Everything you need to work with SQL
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-card rounded-xl border p-5">
                <f.icon className="text-primary size-5" aria-hidden />
                <h3 className="mt-3 font-medium">{f.title}</h3>
                <p className="text-muted-foreground mt-1 text-sm">{f.text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="text-muted-foreground border-t py-6 text-center text-xs">
        SQL Studio · Open toolkit for SQL developers · No data leaves your browser
      </footer>
    </div>
  );
}
