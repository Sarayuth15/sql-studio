"use client";

import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/hooks/use-copy";

export function CopyButton({
  text,
  label = "Copy",
  size = "sm",
  variant = "outline",
  disabled,
}: {
  text: string;
  label?: string;
  size?: "sm" | "icon-sm";
  variant?: "outline" | "ghost" | "secondary";
  disabled?: boolean;
}) {
  const { copied, copy } = useCopy();
  return (
    <Button
      variant={variant}
      size={size}
      onClick={() => copy(text)}
      disabled={disabled || !text}
      aria-label={size === "icon-sm" ? label : undefined}
    >
      {copied ? <Check /> : <Copy />}
      {size !== "icon-sm" && (copied ? "Copied" : label)}
    </Button>
  );
}
