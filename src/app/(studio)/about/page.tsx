import type { Metadata } from "next";
import { Check, Minus, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DIALECT_LIST } from "@/config/dialects";
import { APP_VERSION } from "@/config/navigation";

export const metadata: Metadata = { title: "About" };

const FEATURE_ROWS: [string, (d: (typeof DIALECT_LIST)[number]) => boolean | "partial"][] = [
  ["Formatting (sql-formatter)", () => true],
  [
    "Parser validation & table/column extraction (node-sql-parser)",
    (d) => (d.parser ? "partial" : false),
  ],
  ["CREATE / DROP DATABASE", (d) => d.features.createDatabase],
  ["TRUNCATE TABLE", (d) => d.features.truncate],
  ["FULL OUTER JOIN", (d) => d.features.fullOuterJoin],
  ["ALTER TABLE ... ADD CONSTRAINT", (d) => d.features.addConstraint],
  ["ALTER COLUMN type", (d) => d.features.alterColumnType],
  ["CREATE TABLE IF NOT EXISTS", (d) => d.features.ifNotExistsTable],
  ["Native BOOLEAN type", (d) => d.features.booleanType],
];

function Mark({ value }: { value: boolean | "partial" }) {
  if (value === "partial")
    return <Minus className="text-warning mx-auto size-4" aria-label="Subset" />;
  return value ? (
    <Check className="text-success mx-auto size-4" aria-label="Supported" />
  ) : (
    <X className="text-muted-foreground mx-auto size-4" aria-label="Not supported" />
  );
}

export default function AboutPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-semibold">About SQL Studio</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Version {APP_VERSION}. A browser-based toolkit for writing, formatting, validating,
          analyzing and running SQL.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Privacy and security</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Everything runs in your browser. There is no backend that executes SQL, and a Content
            Security Policy blocks network requests to other servers.
          </p>
          <p>
            Saved work is stored in IndexedDB (snippets, schema projects, editor tabs, history) and
            localStorage (preferences). SQL Studio never asks for or stores database passwords or
            connection strings, and it does not connect to remote databases.
          </p>
          <p>
            Imported files are validated and imported SQL is never executed automatically.
            Statements that change data in the playground ask for confirmation first.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dialect support</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 pr-4 font-medium">Feature</th>
                {DIALECT_LIST.map((d) => (
                  <th key={d.id} className="py-2 text-center font-medium">
                    {d.shortLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FEATURE_ROWS.map(([label, fn]) => (
                <tr key={label} className="border-b last:border-0">
                  <td className="py-2 pr-4">{label}</td>
                  {DIALECT_LIST.map((d) => (
                    <td key={d.id} className="py-2">
                      <Mark value={fn(d)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-muted-foreground mt-3 text-xs">
            “Subset” means the bundled parser understands common syntax but not every vendor
            extension; a parser warning does not prove the SQL is invalid. No dialect is claimed to
            be fully supported.
          </p>
          <ul className="text-muted-foreground mt-3 list-disc space-y-1 pl-5 text-xs">
            {DIALECT_LIST.flatMap((d) =>
              d.notes.map((n) => <li key={`${d.id}-${n}`}>{`${d.label}: ${n}`}</li>),
            )}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Known limitations</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li>
              The Playground, the Editor&apos;s Run button and the Learning Center execute SQL with
              SQLite (sql.js). Dialect-specific syntax of PostgreSQL, MySQL or SQL Server may fail
              there.
            </li>
            <li>
              The playground database lives in memory and resets when the page reloads. Export it as
              a .sqlite file to keep a copy.
            </li>
            <li>
              The Query Analyzer is static analysis: it does not produce execution plans or
              performance guarantees.
            </li>
            <li>
              Queries edited in the Query Builder&apos;s SQL mode are not converted back into the
              visual builder.
            </li>
            <li>
              SQL is not automatically translated between dialects; generators and the builder emit
              dialect-specific syntax and warn when a feature is unsupported.
            </li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Built with</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui on Radix UI, Lucide
          icons, Monaco Editor, sql-formatter, node-sql-parser, sql.js (SQLite/WebAssembly), Dexie
          (IndexedDB), Zod, React Hook Form, Vitest, React Testing Library and Playwright.
        </CardContent>
      </Card>
    </div>
  );
}
