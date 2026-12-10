import { AlertTriangle, CheckCircle2, CircleX, Info } from "lucide-react";
import type { Diagnostic } from "@/types/sql";

export function ProblemsList({
  diagnostics,
  checked,
}: {
  diagnostics: Diagnostic[];
  checked: boolean;
}) {
  if (!checked)
    return (
      <p className="text-muted-foreground p-3 text-xs">
        Validation runs automatically while you type.
      </p>
    );
  if (diagnostics.length === 0) {
    return (
      <p className="text-muted-foreground flex items-center gap-2 p-3 text-xs">
        <CheckCircle2 className="text-success size-4" /> No problems found.
      </p>
    );
  }
  return (
    <ul className="divide-y text-xs" aria-label="Problems">
      {diagnostics.map((d, i) => (
        <li key={i} className="flex items-start gap-2 px-3 py-1.5">
          {d.severity === "error" ? (
            <CircleX className="text-destructive mt-0.5 size-3.5 shrink-0" aria-label="Error" />
          ) : d.severity === "warning" ? (
            <AlertTriangle className="text-warning mt-0.5 size-3.5 shrink-0" aria-label="Warning" />
          ) : (
            <Info className="text-primary mt-0.5 size-3.5 shrink-0" aria-label="Info" />
          )}
          <span className="flex-1">{d.message}</span>
          <span className="text-muted-foreground shrink-0 tabular-nums">
            Ln {d.line}, Col {d.column}
          </span>
        </li>
      ))}
    </ul>
  );
}
