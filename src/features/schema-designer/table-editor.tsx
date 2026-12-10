"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getDialect } from "@/config/dialects";
import { createId } from "@/lib/db";
import { cn } from "@/lib/utils";
import type { SchemaColumn, SchemaTable } from "@/schemas/schema-project";
import type { DialectId } from "@/types/sql";

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function newColumn(name = "", type = "INTEGER"): SchemaColumn {
  return {
    id: createId(),
    name,
    type,
    length: "",
    nullable: true,
    primaryKey: false,
    unique: false,
    autoIncrement: false,
    default: { kind: "none", value: "" },
  };
}

function NameInput({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  className?: string;
}) {
  const invalid = !NAME.test(value);
  return (
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      aria-invalid={invalid}
      title={
        invalid
          ? "Use letters, digits and underscores; start with a letter or underscore"
          : undefined
      }
      className={cn("h-8 font-mono text-xs", className)}
    />
  );
}

export function TableEditor({
  table,
  dialect,
  onChange,
  onDelete,
}: {
  table: SchemaTable;
  dialect: DialectId;
  onChange: (table: SchemaTable) => void;
  onDelete: () => void;
}) {
  const d = getDialect(dialect);
  const updateColumn = (id: string, changes: Partial<SchemaColumn>) =>
    onChange({
      ...table,
      columns: table.columns.map((c) => (c.id === id ? { ...c, ...changes } : c)),
    });

  return (
    <Card className="gap-3 py-4" data-testid={`table-card-${table.name}`}>
      <CardHeader className="flex flex-row items-center gap-2 px-4">
        <NameInput
          label="Table name"
          value={table.name}
          onChange={(name) => onChange({ ...table, name })}
          className="w-56 text-sm font-semibold"
        />
        <span className="text-muted-foreground text-xs">{table.columns.length} columns</span>
        <Button variant="ghost" size="sm" className="text-destructive ml-auto" onClick={onDelete}>
          <Trash2 /> Delete table
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-xs" aria-label={`Columns of ${table.name}`}>
            <thead>
              <tr className="text-muted-foreground text-left">
                <th className="pb-1 font-medium">Name</th>
                <th className="pb-1 font-medium">Type</th>
                <th className="pb-1 font-medium">Length</th>
                <th className="pb-1 text-center font-medium" title="Primary key">
                  PK
                </th>
                <th className="pb-1 text-center font-medium">Null</th>
                <th className="pb-1 text-center font-medium">Unique</th>
                <th className="pb-1 text-center font-medium" title="Auto increment">
                  Auto
                </th>
                <th className="pb-1 font-medium">Default</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {table.columns.map((c) => {
                const types = d.dataTypes.includes(c.type.toUpperCase())
                  ? d.dataTypes
                  : [c.type.toUpperCase(), ...d.dataTypes];
                return (
                  <tr key={c.id} className="align-middle">
                    <td className="py-1 pr-2">
                      <NameInput
                        label="Column name"
                        value={c.name}
                        onChange={(name) => updateColumn(c.id, { name })}
                        className="w-40"
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <Select
                        value={c.type.toUpperCase()}
                        onValueChange={(type) => updateColumn(c.id, { type })}
                      >
                        <SelectTrigger
                          size="sm"
                          className="w-40 text-xs"
                          aria-label={`Type of ${c.name}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {types.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="py-1 pr-2">
                      <Input
                        className="h-8 w-20 text-xs"
                        aria-label={`Length of ${c.name}`}
                        value={c.length}
                        onChange={(e) => updateColumn(c.id, { length: e.target.value })}
                      />
                    </td>
                    <td className="py-1 text-center">
                      <Checkbox
                        aria-label={`${c.name} is primary key`}
                        checked={c.primaryKey}
                        onCheckedChange={(v) =>
                          updateColumn(c.id, {
                            primaryKey: v === true,
                            nullable: v === true ? false : c.nullable,
                          })
                        }
                      />
                    </td>
                    <td className="py-1 text-center">
                      <Checkbox
                        aria-label={`${c.name} is nullable`}
                        checked={c.nullable && !c.primaryKey}
                        disabled={c.primaryKey}
                        onCheckedChange={(v) => updateColumn(c.id, { nullable: v === true })}
                      />
                    </td>
                    <td className="py-1 text-center">
                      <Checkbox
                        aria-label={`${c.name} is unique`}
                        checked={c.unique}
                        onCheckedChange={(v) => updateColumn(c.id, { unique: v === true })}
                      />
                    </td>
                    <td className="py-1 text-center">
                      <Checkbox
                        aria-label={`${c.name} auto increments`}
                        checked={c.autoIncrement}
                        onCheckedChange={(v) => updateColumn(c.id, { autoIncrement: v === true })}
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <div className="flex gap-1">
                        <Select
                          value={c.default.kind}
                          onValueChange={(kind) =>
                            updateColumn(c.id, {
                              default: {
                                ...c.default,
                                kind: kind as SchemaColumn["default"]["kind"],
                              },
                            })
                          }
                        >
                          <SelectTrigger
                            size="sm"
                            className="w-28 text-xs"
                            aria-label={`Default kind for ${c.name}`}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">No default</SelectItem>
                            <SelectItem value="literal">Value</SelectItem>
                            <SelectItem value="expression">Expression</SelectItem>
                          </SelectContent>
                        </Select>
                        {c.default.kind !== "none" && (
                          <Input
                            className="h-8 w-32 font-mono text-xs"
                            aria-label={`Default value for ${c.name}`}
                            placeholder={
                              c.default.kind === "expression" ? "CURRENT_TIMESTAMP" : "value"
                            }
                            value={c.default.value}
                            onChange={(e) =>
                              updateColumn(c.id, {
                                default: { ...c.default, value: e.target.value },
                              })
                            }
                          />
                        )}
                      </div>
                    </td>
                    <td className="py-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove column ${c.name}`}
                        onClick={() =>
                          onChange({
                            ...table,
                            columns: table.columns.filter((x) => x.id !== c.id),
                          })
                        }
                      >
                        <Trash2 />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="w-fit"
          onClick={() =>
            onChange({
              ...table,
              columns: [
                ...table.columns,
                newColumn(`column_${table.columns.length + 1}`, d.dataTypes[0]),
              ],
            })
          }
        >
          <Plus /> Add column
        </Button>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold">Indexes</p>
            {table.indexes.map((ix) => (
              <div key={ix.id} className="flex flex-col gap-1 rounded-md border p-2">
                <div className="flex items-center gap-1">
                  <NameInput
                    label="Index name"
                    value={ix.name}
                    onChange={(name) =>
                      onChange({
                        ...table,
                        indexes: table.indexes.map((x) => (x.id === ix.id ? { ...x, name } : x)),
                      })
                    }
                    className="flex-1"
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove index ${ix.name}`}
                    onClick={() =>
                      onChange({ ...table, indexes: table.indexes.filter((x) => x.id !== ix.id) })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {table.columns.map((c) => (
                    <label key={c.id} className="flex items-center gap-1 font-mono text-[11px]">
                      <Checkbox
                        checked={ix.columns.includes(c.id)}
                        onCheckedChange={(v) =>
                          onChange({
                            ...table,
                            indexes: table.indexes.map((x) =>
                              x.id === ix.id
                                ? {
                                    ...x,
                                    columns:
                                      v === true
                                        ? [...x.columns, c.id]
                                        : x.columns.filter((id) => id !== c.id),
                                  }
                                : x,
                            ),
                          })
                        }
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
                <label className="flex items-center gap-1 text-[11px]">
                  <Checkbox
                    checked={ix.unique}
                    onCheckedChange={(v) =>
                      onChange({
                        ...table,
                        indexes: table.indexes.map((x) =>
                          x.id === ix.id ? { ...x, unique: v === true } : x,
                        ),
                      })
                    }
                  />{" "}
                  Unique
                </label>
              </div>
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="w-fit text-xs"
              disabled={table.columns.length === 0}
              onClick={() =>
                onChange({
                  ...table,
                  indexes: [
                    ...table.indexes,
                    {
                      id: createId(),
                      name: `idx_${table.name}_${table.indexes.length + 1}`,
                      columns: [table.columns[0].id],
                      unique: false,
                    },
                  ],
                })
              }
            >
              <Plus className="size-3" /> Add index
            </Button>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold">Unique constraints (multi-column)</p>
            {table.uniques.map((u) => (
              <div key={u.id} className="flex flex-col gap-1 rounded-md border p-2">
                <div className="flex items-center gap-1">
                  <NameInput
                    label="Constraint name"
                    value={u.name}
                    onChange={(name) =>
                      onChange({
                        ...table,
                        uniques: table.uniques.map((x) => (x.id === u.id ? { ...x, name } : x)),
                      })
                    }
                    className="flex-1"
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove constraint ${u.name}`}
                    onClick={() =>
                      onChange({ ...table, uniques: table.uniques.filter((x) => x.id !== u.id) })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {table.columns.map((c) => (
                    <label key={c.id} className="flex items-center gap-1 font-mono text-[11px]">
                      <Checkbox
                        checked={u.columns.includes(c.id)}
                        onCheckedChange={(v) =>
                          onChange({
                            ...table,
                            uniques: table.uniques.map((x) =>
                              x.id === u.id
                                ? {
                                    ...x,
                                    columns:
                                      v === true
                                        ? [...x.columns, c.id]
                                        : x.columns.filter((id) => id !== c.id),
                                  }
                                : x,
                            ),
                          })
                        }
                      />
                      {c.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="w-fit text-xs"
              disabled={table.columns.length === 0}
              onClick={() =>
                onChange({
                  ...table,
                  uniques: [
                    ...table.uniques,
                    {
                      id: createId(),
                      name: `uq_${table.name}_${table.uniques.length + 1}`,
                      columns: [table.columns[0].id],
                    },
                  ],
                })
              }
            >
              <Plus className="size-3" /> Add unique constraint
            </Button>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold">Check constraints</p>
            {table.checks.map((ck) => (
              <div key={ck.id} className="flex flex-col gap-1 rounded-md border p-2">
                <div className="flex items-center gap-1">
                  <NameInput
                    label="Check name"
                    value={ck.name}
                    onChange={(name) =>
                      onChange({
                        ...table,
                        checks: table.checks.map((x) => (x.id === ck.id ? { ...x, name } : x)),
                      })
                    }
                    className="flex-1"
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove check ${ck.name}`}
                    onClick={() =>
                      onChange({ ...table, checks: table.checks.filter((x) => x.id !== ck.id) })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
                <Input
                  className="h-8 font-mono text-xs"
                  aria-label="Check expression"
                  placeholder="price >= 0"
                  value={ck.expression}
                  onChange={(e) =>
                    onChange({
                      ...table,
                      checks: table.checks.map((x) =>
                        x.id === ck.id ? { ...x, expression: e.target.value } : x,
                      ),
                    })
                  }
                />
              </div>
            ))}
            <Button
              size="sm"
              variant="ghost"
              className="w-fit text-xs"
              onClick={() =>
                onChange({
                  ...table,
                  checks: [
                    ...table.checks,
                    {
                      id: createId(),
                      name: `ck_${table.name}_${table.checks.length + 1}`,
                      expression: "",
                    },
                  ],
                })
              }
            >
              <Plus className="size-3" /> Add check
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
