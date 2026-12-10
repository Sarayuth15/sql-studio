"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Code2, Download } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/common/copy-button";
import { DialectSelect } from "@/components/common/dialect-select";
import { MessageList } from "@/components/common/messages";
import { SqlCodeBlock } from "@/components/common/sql-code-block";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { openInEditor } from "@/features/editor/tabs-repository";
import { usePreferences } from "@/hooks/use-preferences";
import { cn, errorMessage } from "@/lib/utils";
import type { DialectId } from "@/types/sql";
import { safeFileName } from "@/utils/export";
import { downloadText } from "@/utils/files";
import { GENERATOR_GROUPS, GENERATORS } from "./definitions";
// react-hook-form's useFieldArray creates random ids while rendering, so the form renders in the browser only.
const GeneratorForm = dynamic(() => import("./generator-form").then((m) => m.GeneratorForm), {
  ssr: false,
  loading: () => <p className="text-muted-foreground text-sm">Loading form…</p>,
});

export function GeneratorWorkspace() {
  const router = useRouter();
  const [prefs] = usePreferences();
  const [dialect, setDialect] = useState<DialectId>(prefs.defaultDialect);
  const [activeId, setActiveId] = useState(GENERATORS[2].id);
  const definition = GENERATORS.find((g) => g.id === activeId) ?? GENERATORS[0];

  return (
    <div className="flex flex-col gap-4 p-4 md:flex-row md:p-6">
      <nav aria-label="Generators" className="shrink-0 md:w-52">
        <div className="md:hidden">
          <Label htmlFor="gen-picker" className="mb-1.5">
            Statement
          </Label>
          <Select value={activeId} onValueChange={setActiveId}>
            <SelectTrigger id="gen-picker" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GENERATORS.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="hidden flex-col gap-4 md:flex">
          {GENERATOR_GROUPS.map(({ group, label }) => (
            <div key={group}>
              <p className="text-muted-foreground px-2 pb-1 text-[11px] font-semibold tracking-wide uppercase">
                {label}
              </p>
              <ul className="flex flex-col gap-0.5">
                {GENERATORS.filter((g) => g.group === group).map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => setActiveId(g.id)}
                      aria-current={g.id === activeId ? "true" : undefined}
                      className={cn(
                        "hover:bg-accent w-full rounded-md px-2 py-1.5 text-left font-mono text-xs",
                        g.id === activeId && "bg-accent font-semibold",
                      )}
                    >
                      {g.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <section className="flex min-w-0 flex-1 flex-col gap-4" aria-labelledby="gen-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 id="gen-title" className="font-mono text-lg font-semibold">
              {definition.label}
            </h1>
            <p className="text-muted-foreground text-sm">{definition.description}</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="gen-dialect">Dialect</Label>
            <DialectSelect id="gen-dialect" value={dialect} onChange={setDialect} />
          </div>
        </div>

        <GeneratorForm
          key={definition.id}
          definition={definition}
          dialect={dialect}
          renderOutput={({ result, issues }) => (
            <div className="flex flex-col gap-3 2xl:sticky 2xl:top-4">
              <h2 className="text-sm font-medium">Generated SQL</h2>
              {issues.length > 0 ? (
                <MessageList errors={issues.map((i) => i.replace(/^form: /, ""))} />
              ) : result ? (
                <>
                  {result.sql && (
                    <SqlCodeBlock sql={result.sql} label="Generated SQL" className="min-h-24" />
                  )}
                  <MessageList errors={result.errors} warnings={result.warnings} />
                  <div className="flex flex-wrap gap-2">
                    <CopyButton text={result.sql} label="Copy SQL" />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!result.sql}
                      onClick={() =>
                        downloadText(
                          safeFileName(definition.id, "sql"),
                          result.sql,
                          "application/sql",
                        )
                      }
                    >
                      <Download /> Download
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!result.sql}
                      onClick={async () => {
                        try {
                          await openInEditor({ title: definition.label, sql: result.sql, dialect });
                          router.push("/editor");
                        } catch (error) {
                          toast.error(errorMessage(error));
                        }
                      }}
                    >
                      <Code2 /> Open in Editor
                    </Button>
                  </div>
                </>
              ) : null}
            </div>
          )}
        />
      </section>
    </div>
  );
}
