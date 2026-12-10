"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowRight, Code2, FlaskConical } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NAV_ITEMS } from "@/config/navigation";
import { openInEditor } from "@/features/editor/tabs-repository";
import { loadSampleIntoPlayground, sampleScriptFor } from "@/features/samples/load-sample";
import { SAMPLE_PROJECTS, type SampleProject } from "@/features/samples/sample-projects";
import { usePreferences } from "@/hooks/use-preferences";
import { getDb } from "@/lib/db";
import { errorMessage, formatRelativeTime } from "@/lib/utils";

export function DashboardWorkspace() {
  const router = useRouter();
  const [prefs] = usePreferences();
  const [pending, setPending] = useState<SampleProject | null>(null);
  const data = useLiveQuery(async () => {
    try {
      const db = getDb();
      const [snippets, projects, tabs, history, recentSnippets, recentHistory] = await Promise.all([
        db.snippets.count(),
        db.schemaProjects.count(),
        db.editorTabs.count(),
        db.history.count(),
        db.snippets.orderBy("updatedAt").reverse().limit(5).toArray(),
        db.history.orderBy("executedAt").reverse().limit(5).toArray(),
      ]);
      return { snippets, projects, tabs, history, recentSnippets, recentHistory };
    } catch {
      return null;
    }
  }, []);

  const stats = [
    { label: "Saved snippets", value: data?.snippets, href: "/snippets" },
    { label: "Schema projects", value: data?.projects, href: "/schema-designer" },
    { label: "Editor tabs", value: data?.tabs, href: "/editor" },
    { label: "Queries run", value: data?.history, href: "/playground" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-semibold">Welcome to SQL Studio</h1>
        <p className="text-muted-foreground text-sm">
          Write, format, generate and test SQL — everything runs and stays in your browser.
        </p>
      </div>

      {data === null && (
        <p className="text-destructive text-sm">
          Browser storage is unavailable, so saved work cannot be shown.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="bg-card hover:bg-accent rounded-xl border p-4 transition-colors"
          >
            <p className="text-muted-foreground text-xs">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{s.value ?? "–"}</p>
          </Link>
        ))}
      </div>

      <section aria-labelledby="tools-heading" className="flex flex-col gap-3">
        <h2 id="tools-heading" className="font-medium">
          Tools
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {NAV_ITEMS.filter(
            (n) => n.group === "Workspace" || n.group === "Tools" || n.group === "Learn",
          )
            .filter((n) => n.href !== "/dashboard")
            .map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group bg-card hover:border-primary/50 flex flex-col gap-2 rounded-xl border p-4 transition-colors"
                >
                  <Icon className="text-primary size-5" aria-hidden />
                  <p className="font-medium">{item.label}</p>
                  <p className="text-muted-foreground text-xs">{item.description}</p>
                </Link>
              );
            })}
        </div>
      </section>

      <section aria-labelledby="samples-heading" className="flex flex-col gap-3">
        <h2 id="samples-heading" className="font-medium">
          Sample projects
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {SAMPLE_PROJECTS.map((sample) => (
            <Card key={sample.id} className="gap-3 py-4" data-testid={`sample-${sample.id}`}>
              <CardHeader className="px-4">
                <CardTitle className="text-base">{sample.title}</CardTitle>
                <CardDescription>{sample.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 px-4">
                <div className="flex flex-wrap gap-1">
                  {sample.project.tables.map((t) => (
                    <Badge key={t.id} variant="outline" className="font-mono">
                      {t.name}
                    </Badge>
                  ))}
                </div>
                <p className="text-muted-foreground text-xs">
                  {sample.project.relationships.length} relationships · sample INSERTs ·{" "}
                  {sample.selectExamples.length} SELECT and {sample.joinExamples.length} JOIN
                  examples
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await openInEditor({
                          title: sample.title,
                          sql: sampleScriptFor(sample, prefs.defaultDialect),
                          dialect: prefs.defaultDialect,
                        });
                        router.push("/editor");
                      } catch (error) {
                        toast.error(errorMessage(error));
                      }
                    }}
                  >
                    <Code2 /> Open script in Editor
                  </Button>
                  <Button size="sm" onClick={() => setPending(sample)}>
                    <FlaskConical /> Load into Playground
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="gap-2 py-4">
          <CardHeader className="px-4">
            <CardTitle className="text-sm">Recent snippets</CardTitle>
          </CardHeader>
          <CardContent className="px-4">
            {!data?.recentSnippets.length ? (
              <p className="text-muted-foreground text-sm">No snippets yet.</p>
            ) : (
              <ul className="divide-y">
                {data.recentSnippets.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="truncate">{s.title}</span>
                    <span className="text-muted-foreground shrink-0 text-xs">
                      {formatRelativeTime(s.updatedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/snippets"
              className="text-primary mt-2 inline-flex items-center gap-1 text-xs hover:underline"
            >
              All snippets <ArrowRight className="size-3" />
            </Link>
          </CardContent>
        </Card>
        <Card className="gap-2 py-4">
          <CardHeader className="px-4">
            <CardTitle className="text-sm">Recent queries</CardTitle>
          </CardHeader>
          <CardContent className="px-4">
            {!data?.recentHistory.length ? (
              <p className="text-muted-foreground text-sm">
                Queries you run in the Editor or Playground appear here.
              </p>
            ) : (
              <ul className="divide-y">
                {data.recentHistory.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2 py-2">
                    <code className="truncate text-xs">{h.sql.replace(/\s+/g, " ")}</code>
                    <span
                      className={
                        h.ok
                          ? "text-muted-foreground shrink-0 text-xs"
                          : "text-destructive shrink-0 text-xs"
                      }
                    >
                      {h.ok ? formatRelativeTime(h.executedAt) : "failed"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        destructive
        title={`Load "${pending?.title}" into the Playground?`}
        description="This replaces every table in the in-browser playground database with the sample project's tables and data. You can restore the default sample data later with Reset database."
        confirmLabel="Load project"
        onConfirm={async () => {
          const sample = pending;
          setPending(null);
          if (!sample) return;
          try {
            const result = await loadSampleIntoPlayground(sample);
            if (result.error) throw new Error(result.error);
            toast.success(`Loaded "${sample.title}" into the Playground`);
            router.push("/playground");
          } catch (error) {
            toast.error(errorMessage(error));
          }
        }}
      />
    </div>
  );
}
