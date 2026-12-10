"use client";

import { DIALECT_LIST } from "@/config/dialects";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DialectId } from "@/types/sql";
import { cn } from "@/lib/utils";

export function DialectSelect({
  value,
  onChange,
  id,
  className,
  size = "sm",
  exclude = [],
  label = "SQL dialect",
}: {
  value: DialectId;
  onChange: (value: DialectId) => void;
  id?: string;
  className?: string;
  size?: "sm" | "default";
  exclude?: DialectId[];
  label?: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as DialectId)}>
      <SelectTrigger
        id={id}
        size={size}
        className={cn("min-w-44", className)}
        aria-label={id ? undefined : label}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DIALECT_LIST.filter((d) => !exclude.includes(d.id)).map((d) => (
          <SelectItem key={d.id} value={d.id}>
            {d.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
