import { describe, expect, it } from "vitest";
import { safeFileName, toCsv, toJson } from "@/utils/export";
import { FileImportError, MAX_SQL_IMPORT_BYTES, readJsonFile, readSqlFile } from "@/utils/files";
import { parsePreferences, DEFAULT_PREFERENCES } from "@/lib/preferences";

const file = (name: string, text: string, size = text.length) => ({
  name,
  size,
  text: async () => text,
});

describe("CSV and JSON export", () => {
  it("quotes CSV cells that need it", () => {
    expect(
      toCsv(
        ["id", "note"],
        [
          [1, 'say "hi", ok'],
          [2, null],
          [3, "line\nbreak"],
        ],
      ),
    ).toBe('id,note\r\n1,"say ""hi"", ok"\r\n2,\r\n3,"line\nbreak"\r\n');
  });

  it("exports JSON records and keeps duplicate column names", () => {
    expect(JSON.parse(toJson(["id", "id"], [[1, 2]]))).toEqual([{ id: 1, id_2: 2 }]);
  });

  it("builds safe file names", () => {
    expect(safeFileName("My query: v2/final", "sql")).toBe("My-query-v2final.sql");
    expect(safeFileName("???", ".json")).toBe("export.json");
  });
});

describe("file import validation", () => {
  it("accepts .sql files and flags large ones", async () => {
    const result = await readSqlFile(file("schema.sql", "SELECT 1;"));
    expect(result.text).toBe("SELECT 1;");
    expect(result.large).toBe(false);
    expect((await readSqlFile(file("big.sql", "SELECT 1;", 2 * 1024 * 1024))).large).toBe(true);
  });

  it("rejects wrong extensions, empty, oversized and binary files", async () => {
    await expect(readSqlFile(file("image.png", "x"))).rejects.toBeInstanceOf(FileImportError);
    await expect(readSqlFile(file("empty.sql", ""))).rejects.toThrow(/empty/);
    await expect(readSqlFile(file("huge.sql", "x", MAX_SQL_IMPORT_BYTES + 1))).rejects.toThrow(
      /limit/,
    );
    await expect(readSqlFile(file("bin.sql", "a\u0000b"))).rejects.toThrow(/binary/);
  });

  it("parses JSON files and reports invalid JSON", async () => {
    expect(await readJsonFile(file("a.json", '{"a":1}'))).toEqual({ a: 1 });
    await expect(readJsonFile(file("a.json", "{nope"))).rejects.toThrow(/not valid JSON/);
  });
});

describe("preferences parsing", () => {
  it("falls back to defaults for corrupt or invalid values", () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("{bad json")).toEqual(DEFAULT_PREFERENCES);
    expect(
      parsePreferences(
        JSON.stringify({ theme: "neon", editorFontSize: 99, defaultDialect: "mysql" }),
      ),
    ).toMatchObject({
      theme: "system",
      editorFontSize: 14,
      defaultDialect: "mysql",
    });
  });
});
