import { AlertTriangle, CircleX, Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Shows generator/validator errors and warnings consistently. */
export function MessageList({
  errors = [],
  warnings = [],
  notes = [],
}: {
  errors?: string[];
  warnings?: string[];
  notes?: string[];
}) {
  if (!errors.length && !warnings.length && !notes.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {errors.length > 0 && (
        <Alert variant="destructive">
          <CircleX />
          <AlertTitle>
            {errors.length === 1 ? "Cannot generate SQL" : `${errors.length} problems`}
          </AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-0.5 pl-4">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {warnings.length > 0 && (
        <Alert variant="warning">
          <AlertTriangle className="text-warning" />
          <AlertTitle>
            {warnings.length === 1 ? "Warning" : `${warnings.length} warnings`}
          </AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-0.5 pl-4">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      {notes.length > 0 && (
        <Alert variant="info">
          <Info className="text-primary" />
          <AlertDescription>
            <ul className="list-disc space-y-0.5 pl-4">
              {notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
