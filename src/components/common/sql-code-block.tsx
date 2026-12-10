import { tokenize } from "@/lib/sql/lexer";
import { cn } from "@/lib/utils";

const KEYWORDS = new Set(
  (
    "SELECT FROM WHERE AND OR NOT IN IS NULL AS ON JOIN INNER LEFT RIGHT FULL OUTER CROSS GROUP BY ORDER HAVING LIMIT OFFSET FETCH FIRST NEXT ROWS ONLY TOP DISTINCT " +
    "INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP TRUNCATE INDEX UNIQUE PRIMARY KEY FOREIGN REFERENCES CHECK DEFAULT CONSTRAINT " +
    "DATABASE IF EXISTS CASCADE RESTRICT ADD COLUMN RENAME TO TYPE MODIFY BEGIN COMMIT ROLLBACK TRANSACTION WITH UNION ALL EXCEPT INTERSECT CASE WHEN THEN ELSE END " +
    "BETWEEN LIKE ASC DESC EXEC IDENTITY GENERATED ALWAYS AUTO_INCREMENT AUTOINCREMENT PRAGMA RECURSIVE OVER PARTITION"
  ).split(" "),
);

/**
 * Read-only SQL with lightweight syntax colouring. Rendered from lexer tokens as
 * React text nodes, so it never injects HTML.
 */
export function SqlCodeBlock({
  sql,
  className,
  label,
}: {
  sql: string;
  className?: string;
  label?: string;
}) {
  const tokens = tokenize(sql);
  return (
    <pre
      aria-label={label ?? "SQL code"}
      className={cn(
        "bg-muted/40 overflow-x-auto rounded-md border p-3 font-mono text-[13px] leading-relaxed",
        className,
      )}
    >
      <code>
        {tokens.map((t, i) => {
          let cls = "";
          if (t.type === "word" && KEYWORDS.has(t.value.toUpperCase()))
            cls = "text-primary font-medium";
          else if (t.type === "string") cls = "text-emerald-700 dark:text-emerald-400";
          else if (t.type === "number") cls = "text-amber-700 dark:text-amber-400";
          else if (t.type === "line-comment" || t.type === "block-comment")
            cls = "text-muted-foreground italic";
          else if (t.type === "quoted-identifier") cls = "text-violet-700 dark:text-violet-400";
          return cls ? (
            <span key={i} className={cls}>
              {t.value}
            </span>
          ) : (
            t.value
          );
        })}
      </code>
    </pre>
  );
}
