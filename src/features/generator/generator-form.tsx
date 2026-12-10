"use client";

import { useMemo } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { getDialect } from "@/config/dialects";
import { CONDITION_OPERATORS } from "@/lib/sql/conditions";
import { cn } from "@/lib/utils";
import type { DialectId, GeneratedSql } from "@/types/sql";
import { runGenerator, type FieldSpec, type GeneratorDefinition } from "./definitions";

type Values = Record<string, unknown>;

function getError(errors: FieldErrors, path: string): string | undefined {
  let node: unknown = errors;
  for (const key of path.split(".")) {
    if (node && typeof node === "object" && key in node)
      node = (node as Record<string, unknown>)[key];
    else return undefined;
  }
  const message = (node as { message?: unknown } | undefined)?.message;
  return typeof message === "string" ? message : undefined;
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-destructive text-xs">{message}</p> : null;
}

function TypeSelect({
  control,
  name,
  dialect,
  label,
  id,
}: {
  control: Control<Values>;
  name: string;
  dialect: DialectId;
  label: string;
  id?: string;
}) {
  const types = getDialect(dialect).dataTypes;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const value = String(field.value ?? "");
        const options = value && !types.includes(value.toUpperCase()) ? [value, ...types] : types;
        return (
          <Select value={value ? value.toUpperCase() : undefined} onValueChange={field.onChange}>
            <SelectTrigger id={id} size="sm" className="w-40" aria-label={label}>
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              {options.map((t) => (
                <SelectItem key={t} value={t.toUpperCase()}>
                  {t.toUpperCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }}
    />
  );
}

function ColumnsField({
  control,
  register,
  errors,
  name,
  dialect,
}: {
  control: Control<Values>;
  register: UseFormRegister<Values>;
  errors: FieldErrors;
  name: string;
  dialect: DialectId;
}) {
  const { fields, append, remove } = useFieldArray({ control, name: name as never });
  return (
    <div className="flex flex-col gap-2">
      {fields.map((f, i) => (
        <div key={f.id} className="flex flex-col gap-1.5 rounded-md border p-2">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="h-8 w-36 font-mono"
              placeholder="column"
              aria-label={`Column ${i + 1} name`}
              {...register(`${name}.${i}.name`)}
            />
            <TypeSelect
              control={control}
              name={`${name}.${i}.type`}
              dialect={dialect}
              label={`Column ${i + 1} type`}
            />
            <Input
              className="h-8 w-20"
              placeholder="length"
              aria-label={`Column ${i + 1} length`}
              {...register(`${name}.${i}.length`)}
            />
            <Input
              className="h-8 w-40 font-mono"
              placeholder="default"
              aria-label={`Column ${i + 1} default`}
              {...register(`${name}.${i}.defaultValue`)}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => remove(i)}
              aria-label={`Remove column ${i + 1}`}
              disabled={fields.length === 1}
            >
              <Trash2 />
            </Button>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {(
              [
                ["primaryKey", "Primary key"],
                ["autoIncrement", "Auto increment"],
                ["unique", "Unique"],
                ["nullable", "Nullable"],
                ["defaultIsExpression", "Default is expression"],
              ] as const
            ).map(([key, label]) => (
              <Controller
                key={key}
                control={control}
                name={`${name}.${i}.${key}`}
                render={({ field }) => (
                  <Label className="text-xs font-normal">
                    <Checkbox
                      checked={field.value === true}
                      onCheckedChange={(v) => field.onChange(v === true)}
                    />
                    {label}
                  </Label>
                )}
              />
            ))}
          </div>
          <FieldError
            message={
              getError(errors, `${name}.${i}.name`) ??
              getError(errors, `${name}.${i}.type`) ??
              getError(errors, `${name}.${i}.length`) ??
              getError(errors, `${name}.${i}.defaultValue`)
            }
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="w-fit"
        onClick={() =>
          append({
            name: "",
            type: getDialect(dialect).dataTypes[0],
            length: "",
            nullable: true,
            primaryKey: false,
            unique: false,
            autoIncrement: false,
            defaultValue: "",
            defaultIsExpression: false,
          } as never)
        }
      >
        <Plus /> Add column
      </Button>
      <FieldError message={getError(errors, name)} />
    </div>
  );
}

function ConditionsField({
  control,
  register,
  errors,
  name,
}: {
  control: Control<Values>;
  register: UseFormRegister<Values>;
  errors: FieldErrors;
  name: string;
}) {
  const { fields, append, remove } = useFieldArray({ control, name: name as never });
  const values = useWatch({ control, name }) as { operator?: string }[] | undefined;
  return (
    <div className="flex flex-col gap-2">
      {fields.length === 0 && <p className="text-muted-foreground text-xs">No conditions.</p>}
      {fields.map((f, i) => {
        const op = values?.[i]?.operator ?? "=";
        return (
          <div key={f.id} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="h-8 w-36 font-mono"
                placeholder="column"
                aria-label={`Condition ${i + 1} column`}
                {...register(`${name}.${i}.column`)}
              />
              <Controller
                control={control}
                name={`${name}.${i}.operator`}
                render={({ field }) => (
                  <Select value={String(field.value)} onValueChange={field.onChange}>
                    <SelectTrigger
                      size="sm"
                      className="w-32"
                      aria-label={`Condition ${i + 1} operator`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CONDITION_OPERATORS.map((o) => (
                        <SelectItem key={o} value={o}>
                          {o}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {op !== "IS NULL" && op !== "IS NOT NULL" && (
                <Input
                  className="h-8 w-40"
                  placeholder="value"
                  aria-label={`Condition ${i + 1} value`}
                  {...register(`${name}.${i}.value`)}
                />
              )}
              {op === "BETWEEN" && (
                <Input
                  className="h-8 w-32"
                  placeholder="and"
                  aria-label={`Condition ${i + 1} upper bound`}
                  {...register(`${name}.${i}.value2`)}
                />
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => remove(i)}
                aria-label={`Remove condition ${i + 1}`}
              >
                <Trash2 />
              </Button>
            </div>
            <FieldError
              message={
                getError(errors, `${name}.${i}.column`) ??
                getError(errors, `${name}.${i}.value`) ??
                getError(errors, `${name}.${i}.value2`)
              }
            />
          </div>
        );
      })}
      <Button
        size="sm"
        variant="outline"
        className="w-fit"
        onClick={() => append({ column: "", operator: "=", value: "", value2: "" } as never)}
      >
        <Plus /> Add condition
      </Button>
    </div>
  );
}

function AssignmentsField({
  control,
  register,
  errors,
  name,
}: {
  control: Control<Values>;
  register: UseFormRegister<Values>;
  errors: FieldErrors;
  name: string;
}) {
  const { fields, append, remove } = useFieldArray({ control, name: name as never });
  return (
    <div className="flex flex-col gap-2">
      {fields.map((f, i) => (
        <div key={f.id} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="h-8 w-36 font-mono"
              placeholder="column"
              aria-label={`Assignment ${i + 1} column`}
              {...register(`${name}.${i}.column`)}
            />
            <span className="text-sm">=</span>
            <Input
              className="h-8 w-44 font-mono"
              placeholder="value"
              aria-label={`Assignment ${i + 1} value`}
              {...register(`${name}.${i}.value`)}
            />
            <Controller
              control={control}
              name={`${name}.${i}.isExpression`}
              render={({ field }) => (
                <Label className="text-xs font-normal">
                  <Checkbox
                    checked={field.value === true}
                    onCheckedChange={(v) => field.onChange(v === true)}
                  />{" "}
                  Expression
                </Label>
              )}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => remove(i)}
              aria-label={`Remove assignment ${i + 1}`}
              disabled={fields.length === 1}
            >
              <Trash2 />
            </Button>
          </div>
          <FieldError
            message={
              getError(errors, `${name}.${i}.column`) ?? getError(errors, `${name}.${i}.value`)
            }
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="w-fit"
        onClick={() => append({ column: "", value: "", isExpression: false } as never)}
      >
        <Plus /> Add column
      </Button>
    </div>
  );
}

function RowsField({
  control,
  register,
  errors,
  name,
}: {
  control: Control<Values>;
  register: UseFormRegister<Values>;
  errors: FieldErrors;
  name: string;
}) {
  const { fields, append, remove } = useFieldArray({ control, name: name as never });
  return (
    <div className="flex flex-col gap-2">
      {fields.map((f, i) => (
        <div key={f.id} className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground w-12 text-xs">Row {i + 1}</span>
            <Input
              className="h-8 flex-1 font-mono"
              aria-label={`Row ${i + 1} values`}
              {...register(`${name}.${i}.values`)}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => remove(i)}
              aria-label={`Remove row ${i + 1}`}
              disabled={fields.length === 1}
            >
              <Trash2 />
            </Button>
          </div>
          <FieldError message={getError(errors, `${name}.${i}.values`)} />
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="w-fit"
        onClick={() => append({ values: "" } as never)}
      >
        <Plus /> Add row
      </Button>
    </div>
  );
}

export function GeneratorForm({
  definition,
  dialect,
  renderOutput,
}: {
  definition: GeneratorDefinition;
  dialect: DialectId;
  renderOutput: (outcome: { result: GeneratedSql | null; issues: string[] }) => React.ReactNode;
}) {
  const form = useForm<Values>({
    resolver: zodResolver(definition.schema as never) as never,
    defaultValues: definition.defaults,
    mode: "onChange",
  });
  const values = useWatch({ control: form.control }) as Values;
  const errors = form.formState.errors;

  // Live preview: validate the current values and generate SQL for the dialect.
  const outcome = useMemo(
    () => runGenerator(definition, values, dialect),
    [definition, values, dialect],
  );

  const renderField = (field: FieldSpec) => {
    if ("visibleWhen" in field && field.visibleWhen && !field.visibleWhen(values)) return null;
    const id = `gen-${definition.id}-${field.name}`;
    const error = getError(errors, field.name);
    switch (field.kind) {
      case "text":
        return (
          <div key={field.name} className="grid gap-1.5">
            <Label htmlFor={id}>{field.label}</Label>
            <Input
              id={id}
              placeholder={field.placeholder}
              className={cn(field.mono && "font-mono")}
              aria-invalid={!!error}
              {...form.register(field.name)}
            />
            {field.help && <p className="text-muted-foreground text-xs">{field.help}</p>}
            <FieldError message={error} />
          </div>
        );
      case "textarea":
        return (
          <div key={field.name} className="grid gap-1.5">
            <Label htmlFor={id}>{field.label}</Label>
            <Textarea
              id={id}
              placeholder={field.placeholder}
              className="font-mono text-xs"
              aria-invalid={!!error}
              {...form.register(field.name)}
            />
            <FieldError message={error} />
          </div>
        );
      case "checkbox":
        return (
          <div key={field.name} className="grid gap-1">
            <Controller
              control={form.control}
              name={field.name}
              render={({ field: f }) => (
                <Label className="font-normal">
                  <Checkbox
                    checked={f.value === true}
                    onCheckedChange={(v) => f.onChange(v === true)}
                  />
                  {field.label}
                </Label>
              )}
            />
            <FieldError message={error} />
          </div>
        );
      case "select":
        return (
          <div key={field.name} className="grid gap-1.5">
            <Label htmlFor={id}>{field.label}</Label>
            <Controller
              control={form.control}
              name={field.name}
              render={({ field: f }) => (
                <Select value={String(f.value)} onValueChange={f.onChange}>
                  <SelectTrigger id={id} className="w-full sm:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {field.options.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError message={error} />
          </div>
        );
      case "type":
        return (
          <div key={field.name} className="grid gap-1.5">
            <Label htmlFor={id}>{field.label}</Label>
            <div className="flex gap-2">
              <TypeSelect
                control={form.control}
                name={field.name}
                dialect={dialect}
                label={field.label}
                id={id}
              />
              {field.lengthName && (
                <Input
                  className="h-8 w-24"
                  placeholder="length"
                  aria-label="Length or precision"
                  {...form.register(field.lengthName)}
                />
              )}
            </div>
            <FieldError
              message={error ?? (field.lengthName ? getError(errors, field.lengthName) : undefined)}
            />
          </div>
        );
      case "columns":
        return (
          <fieldset key={field.name} className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{field.label}</legend>
            <ColumnsField
              control={form.control}
              register={form.register}
              errors={errors}
              name={field.name}
              dialect={dialect}
            />
          </fieldset>
        );
      case "conditions":
        return (
          <fieldset key={field.name} className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{field.label}</legend>
            <ConditionsField
              control={form.control}
              register={form.register}
              errors={errors}
              name={field.name}
            />
          </fieldset>
        );
      case "assignments":
        return (
          <fieldset key={field.name} className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{field.label}</legend>
            <AssignmentsField
              control={form.control}
              register={form.register}
              errors={errors}
              name={field.name}
            />
          </fieldset>
        );
      case "rows":
        return (
          <fieldset key={field.name} className="grid gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{field.label}</legend>
            {field.help && <p className="text-muted-foreground text-xs">{field.help}</p>}
            <RowsField
              control={form.control}
              register={form.register}
              errors={errors}
              name={field.name}
            />
          </fieldset>
        );
    }
  };

  return (
    <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <form
        className="flex min-w-0 flex-col gap-4"
        onSubmit={(e) => e.preventDefault()}
        noValidate
        aria-label={`${definition.label} options`}
      >
        {definition.fields.map(renderField)}
        <div>
          <Button size="sm" variant="ghost" onClick={() => form.reset(definition.defaults)}>
            Reset form
          </Button>
        </div>
      </form>
      <div className="min-w-0">{renderOutput(outcome)}</div>
    </div>
  );
}
