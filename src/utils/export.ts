/** Serialise query results to CSV (RFC 4180 quoting) and JSON. */

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return /[",\r\n]/.test(text) || /^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(columns: string[], rows: unknown[][]): string {
  const lines = [columns.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  return lines.join("\r\n") + "\r\n";
}

/** Rows as an array of objects. Duplicate column names get a numeric suffix so no value is lost. */
export function toJsonRecords(columns: string[], rows: unknown[][]): Record<string, unknown>[] {
  const keys: string[] = [];
  const seen = new Map<string, number>();
  for (const column of columns) {
    const count = seen.get(column) ?? 0;
    keys.push(count === 0 ? column : `${column}_${count + 1}`);
    seen.set(column, count + 1);
  }
  return rows.map((row) => Object.fromEntries(keys.map((key, i) => [key, row[i] ?? null])));
}

export function toJson(columns: string[], rows: unknown[][]): string {
  return JSON.stringify(toJsonRecords(columns, rows), null, 2);
}

/** Safe file name: letters, digits, dot, dash, underscore. */
export function safeFileName(name: string, extension: string): string {
  const base = name
    .trim()
    .replace(/[^\p{L}\p{N}._ -]+/gu, "")
    .replace(/\s+/g, "-")
    .slice(0, 80);
  return `${base || "export"}.${extension.replace(/^\./, "")}`;
}
