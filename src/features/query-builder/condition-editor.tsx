"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createId } from "@/lib/db";
import {
  CONDITION_OPERATORS,
  NO_VALUE_OPERATORS,
  type Condition,
  type ConditionGroup,
  type ConditionOperator,
} from "@/lib/sql/conditions";
import { cn } from "@/lib/utils";

function newCondition(column = ""): Condition {
  return { kind: "condition", id: createId(), column, operator: "=", value: "" };
}

function ColumnPicker({
  value,
  columns,
  onChange,
  label,
}: {
  value: string;
  columns: string[];
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger size="sm" className="w-44" aria-label={label}>
        <SelectValue placeholder="Column" />
      </SelectTrigger>
      <SelectContent>
        {columns.map((c) => (
          <SelectItem key={c} value={c}>
            {c}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ConditionRow({
  condition,
  columns,
  onChange,
  onRemove,
}: {
  condition: Condition;
  columns: string[];
  onChange: (c: Condition) => void;
  onRemove: () => void;
}) {
  const noValue = NO_VALUE_OPERATORS.has(condition.operator);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ColumnPicker
        label="Condition column"
        value={condition.column}
        columns={columns}
        onChange={(column) => onChange({ ...condition, column })}
      />
      <Select
        value={condition.operator}
        onValueChange={(v) => onChange({ ...condition, operator: v as ConditionOperator })}
      >
        <SelectTrigger size="sm" className="w-32" aria-label="Operator">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CONDITION_OPERATORS.map((op) => (
            <SelectItem key={op} value={op}>
              {op}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!noValue && (
        <Input
          className="h-8 w-40"
          aria-label="Value"
          placeholder={
            condition.operator.includes("IN")
              ? "a, b, c"
              : condition.operator.includes("LIKE")
                ? "pattern%"
                : "value"
          }
          value={condition.value}
          onChange={(e) => onChange({ ...condition, value: e.target.value })}
        />
      )}
      {condition.operator === "BETWEEN" && (
        <>
          <span className="text-muted-foreground text-xs">and</span>
          <Input
            className="h-8 w-32"
            aria-label="Upper bound"
            value={condition.value2 ?? ""}
            onChange={(e) => onChange({ ...condition, value2: e.target.value })}
          />
        </>
      )}
      <Button variant="ghost" size="icon-sm" onClick={onRemove} aria-label="Remove condition">
        <Trash2 />
      </Button>
    </div>
  );
}

/** Editor for a condition group with AND/OR and one level of nested groups. */
export function ConditionGroupEditor({
  group,
  columns,
  onChange,
  nested = false,
  onRemove,
}: {
  group: ConditionGroup;
  columns: string[];
  onChange: (group: ConditionGroup) => void;
  nested?: boolean;
  onRemove?: () => void;
}) {
  const update = (index: number, item: Condition | ConditionGroup) =>
    onChange({ ...group, items: group.items.map((it, i) => (i === index ? item : it)) });
  const remove = (index: number) =>
    onChange({ ...group, items: group.items.filter((_, i) => i !== index) });

  return (
    <div className={cn("flex flex-col gap-2", nested && "rounded-md border border-dashed p-2")}>
      {group.items.length > 1 && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">Combine with</span>
          {(["AND", "OR"] as const).map((c) => (
            <Button
              key={c}
              size="sm"
              className="h-6 px-2 text-xs"
              variant={group.combinator === c ? "secondary" : "ghost"}
              aria-pressed={group.combinator === c}
              onClick={() => onChange({ ...group, combinator: c })}
            >
              {c}
            </Button>
          ))}
        </div>
      )}
      {group.items.map((item, index) =>
        item.kind === "group" ? (
          <ConditionGroupEditor
            key={item.id}
            group={item}
            columns={columns}
            nested
            onChange={(g) => update(index, g)}
            onRemove={() => remove(index)}
          />
        ) : (
          <ConditionRow
            key={item.id}
            condition={item}
            columns={columns}
            onChange={(c) => update(index, c)}
            onRemove={() => remove(index)}
          />
        ),
      )}
      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => onChange({ ...group, items: [...group.items, newCondition(columns[0])] })}
        >
          <Plus className="size-3" /> Condition
        </Button>
        {!nested && (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() =>
              onChange({
                ...group,
                items: [
                  ...group.items,
                  {
                    kind: "group",
                    id: createId(),
                    combinator: group.combinator === "AND" ? "OR" : "AND",
                    items: [newCondition(columns[0])],
                  },
                ],
              })
            }
          >
            <Plus className="size-3" /> Group
          </Button>
        )}
        {nested && onRemove && (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onRemove}>
            <Trash2 className="size-3" /> Remove group
          </Button>
        )}
      </div>
    </div>
  );
}
