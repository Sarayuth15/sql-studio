"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Code2, Download, Minimize2, RotateCcw, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { CopyButton } from "@/components/common/copy-button";
import { DialectSelect } from "@/components/common/dialect-select";
import { FileButton } from "@/components/common/file-button";
import { MessageList } from "@/components/common/messages";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SqlEditor } from "@/features/editor/sql-editor";
import { openInEditor } from "@/features/editor/tabs-repository";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { DEFAULT_FORMAT_OPTIONS, formatSql, minifySql } from "@/lib/sql/formatter";
import { errorMessage } from "@/lib/utils";
import { dialectSchema } from "@/schemas/common";
import { downloadText, readSqlFile } from "@/utils/files";

const SAMPLE = `select c.name, count(o.id) as order_count, sum(o.quantity * p.price) as revenue from customers c join orders o on o.customer_id = c.id join products p on p.id = o.product_id where o.status in ('shipped','delivered') and c.country <> 'Japan' group by c.name having count(o.id) > 1 order by revenue desc;`;

const optionsSchema = z.object({
  dialect: dialectSchema,
  indent: z.enum(["2", "4", "tab"]),
  keywordCase: z.enum(["preserve", "upper", "lower"]),
  linesBetweenQueries: z.coerce.number().int().min(0, "0 or more").max(5, "5 at most"),
  logicalOperatorNewline: z.enum(["before", "after"]),
  commaPosition: z.enum(["trailing", "leading"]),
  expressionWidth: z.coerce.number().int().min(10, "At least 10").max(200, "200 at most"),
  denseOperators: z.boolean(),
  newlineBeforeSemicolon: z.boolean(),
});

type OptionsInput = z.input<typeof optionsSchema>;

const DEFAULTS: OptionsInput = {
  dialect: "postgresql",
  indent: "2",
  keywordCase: DEFAULT_FORMAT_OPTIONS.keywordCase,
  linesBetweenQueries: DEFAULT_FORMAT_OPTIONS.linesBetweenQueries,
  logicalOperatorNewline: DEFAULT_FORMAT_OPTIONS.logicalOperatorNewline,
  commaPosition: DEFAULT_FORMAT_OPTIONS.commaPosition,
  expressionWidth: DEFAULT_FORMAT_OPTIONS.expressionWidth,
  denseOperators: false,
  newlineBeforeSemicolon: false,
};

function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  );
}

export function FormatterWorkspace() {
  const router = useRouter();
  const [input, setInput] = useState(SAMPLE);
  const [mode, setMode] = useState<"format" | "minify">("format");
  const form = useForm<OptionsInput>({
    resolver: zodResolver(optionsSchema),
    defaultValues: DEFAULTS,
    mode: "onChange",
  });
  const values = useWatch({ control: form.control });
  const debouncedInput = useDebouncedValue(input, 200);

  const output = useMemo((): { sql: string; error: string | null } => {
    const parsed = optionsSchema.safeParse(values);
    if (!parsed.success)
      return { sql: "", error: "Fix the highlighted options to update the preview." };
    if (mode === "minify") return { sql: minifySql(debouncedInput), error: null };
    const o = parsed.data;
    try {
      return {
        sql: formatSql(debouncedInput, {
          dialect: o.dialect,
          tabWidth: o.indent === "4" ? 4 : 2,
          useTabs: o.indent === "tab",
          keywordCase: o.keywordCase,
          linesBetweenQueries: o.linesBetweenQueries,
          logicalOperatorNewline: o.logicalOperatorNewline,
          commaPosition: o.commaPosition,
          expressionWidth: o.expressionWidth,
          denseOperators: o.denseOperators,
          newlineBeforeSemicolon: o.newlineBeforeSemicolon,
        }),
        error: null,
      };
    } catch (error) {
      return {
        sql: "",
        error: `The formatter could not parse this SQL for the selected dialect: ${errorMessage(error)}`,
      };
    }
  }, [values, debouncedInput, mode]);

  const errors = form.formState.errors;
  const dialect = values.dialect ?? "postgresql";

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <div
        className="flex flex-wrap items-center gap-2"
        role="toolbar"
        aria-label="Formatter actions"
      >
        <Button
          size="sm"
          variant={mode === "format" ? "default" : "outline"}
          onClick={() => setMode("format")}
          aria-pressed={mode === "format"}
        >
          <Wand2 /> Format
        </Button>
        <Button
          size="sm"
          variant={mode === "minify" ? "default" : "outline"}
          onClick={() => setMode("minify")}
          aria-pressed={mode === "minify"}
        >
          <Minimize2 /> Minify
        </Button>
        <CopyButton text={output.sql} label="Copy result" />
        <Button
          size="sm"
          variant="outline"
          disabled={!output.sql}
          onClick={() =>
            downloadText(
              mode === "minify" ? "minified.sql" : "formatted.sql",
              output.sql,
              "application/sql",
            )
          }
        >
          <Download /> Download
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!output.sql}
          onClick={async () => {
            try {
              await openInEditor({ title: "Formatted SQL", sql: output.sql, dialect });
              router.push("/editor");
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
        >
          <Code2 /> Open in Editor
        </Button>
        <FileButton
          accept=".sql,.txt"
          onFile={async (file) => {
            try {
              const result = await readSqlFile(file);
              setInput(result.text);
            } catch (error) {
              toast.error(errorMessage(error));
            }
          }}
        >
          Import .sql
        </FileButton>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            form.reset(DEFAULTS);
            setInput(SAMPLE);
            setMode("format");
          }}
        >
          <RotateCcw /> Reset
        </Button>
      </div>

      <div className="grid gap-4 xl:grid-cols-[280px_1fr]">
        <form
          className="grid content-start gap-3 rounded-lg border p-4"
          aria-label="Formatting options"
          onSubmit={(e) => e.preventDefault()}
        >
          <Field label="Dialect" htmlFor="fmt-dialect">
            <Controller
              control={form.control}
              name="dialect"
              render={({ field }) => (
                <DialectSelect
                  id="fmt-dialect"
                  value={field.value}
                  onChange={field.onChange}
                  size="default"
                  className="w-full"
                />
              )}
            />
          </Field>
          <Field label="Indentation" htmlFor="fmt-indent">
            <Controller
              control={form.control}
              name="indent"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="fmt-indent" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2">2 spaces</SelectItem>
                    <SelectItem value="4">4 spaces</SelectItem>
                    <SelectItem value="tab">Tabs</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="Keyword case" htmlFor="fmt-case">
            <Controller
              control={form.control}
              name="keywordCase"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="fmt-case" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upper">UPPERCASE</SelectItem>
                    <SelectItem value="lower">lowercase</SelectItem>
                    <SelectItem value="preserve">Preserve</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="Comma placement" htmlFor="fmt-comma">
            <Controller
              control={form.control}
              name="commaPosition"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="fmt-comma" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="trailing">End of line (a,)</SelectItem>
                    <SelectItem value="leading">Start of line (, a)</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field label="AND / OR line breaks" htmlFor="fmt-logical">
            <Controller
              control={form.control}
              name="logicalOperatorNewline"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="fmt-logical" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="before">Break before AND/OR</SelectItem>
                    <SelectItem value="after">Break after AND/OR</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Blank lines between statements"
              htmlFor="fmt-lines"
              error={errors.linesBetweenQueries?.message}
            >
              <Input
                id="fmt-lines"
                type="number"
                min={0}
                max={5}
                aria-invalid={!!errors.linesBetweenQueries}
                {...form.register("linesBetweenQueries")}
              />
            </Field>
            <Field
              label="Inline expression width"
              htmlFor="fmt-width"
              error={errors.expressionWidth?.message}
            >
              <Input
                id="fmt-width"
                type="number"
                min={10}
                max={200}
                aria-invalid={!!errors.expressionWidth}
                {...form.register("expressionWidth")}
              />
            </Field>
          </div>
          <Controller
            control={form.control}
            name="denseOperators"
            render={({ field }) => (
              <Label className="font-normal">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />{" "}
                Dense operators (a=b)
              </Label>
            )}
          />
          <Controller
            control={form.control}
            name="newlineBeforeSemicolon"
            render={({ field }) => (
              <Label className="font-normal">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                />{" "}
                Semicolon on its own line
              </Label>
            )}
          />
          <p className="text-muted-foreground text-xs">
            Formatting uses sql-formatter, which covers each dialect&apos;s common syntax but not
            every vendor extension. Minify removes comments and extra whitespace outside strings.
          </p>
        </form>

        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <section className="flex min-w-0 flex-col gap-2" aria-label="Input SQL">
            <h2 className="text-sm font-medium">Input</h2>
            <div className="h-[460px] overflow-hidden rounded-lg border">
              <SqlEditor
                path="formatter-input.sql"
                value={input}
                onChange={setInput}
                dialect={dialect}
                ariaLabel="SQL to format"
                minimal
              />
            </div>
          </section>
          <section className="flex min-w-0 flex-col gap-2" aria-label="Formatted SQL preview">
            <h2 className="text-sm font-medium">
              {mode === "minify" ? "Minified preview" : "Formatted preview"}
            </h2>
            <div className="h-[460px] overflow-hidden rounded-lg border">
              <SqlEditor
                path="formatter-output.sql"
                value={output.sql}
                dialect={dialect}
                readOnly
                ariaLabel="Formatted SQL"
                minimal
              />
            </div>
            {output.error && <MessageList errors={[output.error]} />}
          </section>
        </div>
      </div>
    </div>
  );
}
