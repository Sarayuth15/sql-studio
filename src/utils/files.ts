/** Browser file helpers: downloads and validated text-file imports. */

export const MAX_SQL_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB
export const LARGE_SQL_WARNING_BYTES = 1 * 1024 * 1024; // 1 MB
export const MAX_JSON_IMPORT_BYTES = 20 * 1024 * 1024; // 20 MB

export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(fileName: string, content: string, mime = "text/plain"): void {
  downloadBlob(fileName, new Blob([content], { type: `${mime};charset=utf-8` }));
}

export class FileImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileImportError";
  }
}

export interface ReadTextOptions {
  extensions: string[];
  maxBytes: number;
}

export interface ReadTextResult {
  name: string;
  text: string;
  size: number;
  /** true when the file is big enough to slow the editor down */
  large: boolean;
}

/** Minimal File-like shape so helpers work with DOM Files and test doubles. */
export interface TextFileLike {
  name: string;
  size: number;
  text(): Promise<string>;
}

export function validateFile(
  file: Pick<TextFileLike, "name" | "size">,
  options: ReadTextOptions,
): void {
  const lower = file.name.toLowerCase();
  if (!options.extensions.some((ext) => lower.endsWith(ext))) {
    throw new FileImportError(
      `Unsupported file type. Choose a ${options.extensions.join(" or ")} file.`,
    );
  }
  if (file.size === 0) throw new FileImportError("The file is empty.");
  if (file.size > options.maxBytes) {
    throw new FileImportError(
      `The file is ${formatBytes(file.size)}; the limit is ${formatBytes(options.maxBytes)}.`,
    );
  }
}

export async function readTextFile(
  file: TextFileLike,
  options: ReadTextOptions,
): Promise<ReadTextResult> {
  validateFile(file, options);
  const text = await file.text();
  if (text.includes("\u0000")) throw new FileImportError("The file looks binary, not text.");
  return { name: file.name, text, size: file.size, large: file.size > LARGE_SQL_WARNING_BYTES };
}

export async function readSqlFile(file: TextFileLike): Promise<ReadTextResult> {
  return readTextFile(file, { extensions: [".sql", ".txt"], maxBytes: MAX_SQL_IMPORT_BYTES });
}

export async function readJsonFile(file: TextFileLike): Promise<unknown> {
  const { text } = await readTextFile(file, {
    extensions: [".json"],
    maxBytes: MAX_JSON_IMPORT_BYTES,
  });
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new FileImportError("The file is not valid JSON.");
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
