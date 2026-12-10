"use client";

import { useRef } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

/** A button that opens a file picker. The input is reset so the same file can be chosen twice. */
export function FileButton({
  accept,
  onFile,
  children,
  variant = "outline",
  size = "sm",
  disabled,
}: {
  accept: string;
  onFile: (file: File) => void;
  children: React.ReactNode;
  variant?: "outline" | "ghost" | "secondary" | "default";
  size?: "sm" | "default";
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        variant={variant}
        size={size}
        onClick={() => input.current?.click()}
        disabled={disabled}
      >
        <Upload />
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </>
  );
}
