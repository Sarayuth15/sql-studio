import { describe, expect, it } from "vitest";
import { offsetToPosition, splitStatements, tokenize } from "@/lib/sql/lexer";

describe("tokenize", () => {
  it("separates strings, comments, identifiers and words", () => {
    const tokens = tokenize(`SELECT "a b", 'it''s' -- note\nFROM [t] /* c */;`).filter(
      (t) => t.type !== "whitespace",
    );
    expect(tokens.map((t) => t.type)).toEqual([
      "word",
      "quoted-identifier",
      "punctuation",
      "string",
      "line-comment",
      "word",
      "quoted-identifier",
      "block-comment",
      "semicolon",
    ]);
  });

  it("flags unterminated strings and comments", () => {
    expect(tokenize("SELECT 'abc").at(-1)?.unterminated).toBe(true);
    expect(tokenize("SELECT 1 /* open").at(-1)?.unterminated).toBe(true);
  });

  it("reads PostgreSQL dollar-quoted strings as one token", () => {
    const tokens = tokenize("SELECT $$ a; b $$;");
    expect(tokens.find((t) => t.type === "string")?.value).toBe("$$ a; b $$");
  });
});

describe("splitStatements", () => {
  it("ignores semicolons inside strings and comments", () => {
    const statements = splitStatements("SELECT ';'; -- x;\nSELECT 2; /* ; */ SELECT 3");
    expect(statements.map((s) => s.text)).toEqual(["SELECT ';'", "SELECT 2", "SELECT 3"]);
  });

  it("drops empty statements", () => {
    expect(splitStatements(";;  ;")).toHaveLength(0);
  });
});

describe("offsetToPosition", () => {
  it("returns 1-based line and column", () => {
    expect(offsetToPosition("ab\ncd", 4)).toEqual({ line: 2, column: 2 });
  });
});
