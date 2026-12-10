/**
 * A small, dialect-tolerant SQL tokenizer.
 *
 * It is not a parser: it only understands enough to tell strings, comments,
 * quoted identifiers, numbers, words and punctuation apart. Formatting,
 * minifying, statement splitting and lexical validation build on it.
 */

export type TokenType =
  | "whitespace"
  | "line-comment"
  | "block-comment"
  | "string"
  | "quoted-identifier"
  | "number"
  | "word"
  | "parameter"
  | "operator"
  | "punctuation"
  | "semicolon";

export interface Token {
  type: TokenType;
  value: string;
  start: number;
  end: number;
  /** true when a string/comment/identifier is missing its closing delimiter */
  unterminated?: boolean;
}

const WORD_START = /[A-Za-z_À-￿]/;
const WORD_PART = /[A-Za-z0-9_$À-￿]/;
const DIGIT = /[0-9]/;
const OPERATOR_CHARS = "+-*/%<>=!~^&|:@#?";
const PUNCTUATION = "(),.[]{}";

function readQuoted(
  input: string,
  start: number,
  quote: string,
  allowDoubled: boolean,
  allowBackslash: boolean,
) {
  let i = start + 1;
  while (i < input.length) {
    const ch = input[i];
    if (allowBackslash && ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === quote) {
      if (allowDoubled && input[i + 1] === quote) {
        i += 2;
        continue;
      }
      return { end: i + 1, unterminated: false };
    }
    i += 1;
  }
  return { end: input.length, unterminated: true };
}

export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  const push = (type: TokenType, start: number, end: number, unterminated = false) => {
    tokens.push({
      type,
      value: input.slice(start, end),
      start,
      end,
      ...(unterminated ? { unterminated } : {}),
    });
    i = end;
  };

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (/\s/.test(ch)) {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j])) j += 1;
      push("whitespace", i, j);
      continue;
    }

    if (ch === "-" && next === "-") {
      let j = i + 2;
      while (j < input.length && input[j] !== "\n") j += 1;
      push("line-comment", i, j);
      continue;
    }

    if (
      ch === "#" &&
      (i === 0 || /\s/.test(input[i - 1]) || input[i - 1] === ";") &&
      next !== "{"
    ) {
      // MySQL-style "#" comment only when it starts a line/statement position.
      const lineStart = input.lastIndexOf("\n", i - 1) + 1;
      if (input.slice(lineStart, i).trim() === "") {
        let j = i + 1;
        while (j < input.length && input[j] !== "\n") j += 1;
        push("line-comment", i, j);
        continue;
      }
    }

    if (ch === "/" && next === "*") {
      const close = input.indexOf("*/", i + 2);
      if (close === -1) push("block-comment", i, input.length, true);
      else push("block-comment", i, close + 2);
      continue;
    }

    // E'...' (PostgreSQL escape strings), N'...' (national strings), X'..' (blobs)
    if (
      (ch === "E" || ch === "e" || ch === "N" || ch === "n" || ch === "X" || ch === "x") &&
      next === "'"
    ) {
      const { end, unterminated } = readQuoted(input, i + 1, "'", true, ch === "E" || ch === "e");
      push("string", i, end, unterminated);
      continue;
    }

    if (ch === "'") {
      const { end, unterminated } = readQuoted(input, i, "'", true, false);
      push("string", i, end, unterminated);
      continue;
    }

    // PostgreSQL dollar-quoted strings: $$...$$ or $tag$...$tag$
    if (ch === "$") {
      const match = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(input.slice(i));
      if (match) {
        const tag = match[0];
        const close = input.indexOf(tag, i + tag.length);
        if (close === -1) push("string", i, input.length, true);
        else push("string", i, close + tag.length);
        continue;
      }
      const param = /^\$[0-9]+/.exec(input.slice(i));
      if (param) {
        push("parameter", i, i + param[0].length);
        continue;
      }
    }

    if (ch === '"') {
      const { end, unterminated } = readQuoted(input, i, '"', true, false);
      push("quoted-identifier", i, end, unterminated);
      continue;
    }

    if (ch === "`") {
      const { end, unterminated } = readQuoted(input, i, "`", true, false);
      push("quoted-identifier", i, end, unterminated);
      continue;
    }

    if (ch === "[") {
      // Treat [name] as a SQL Server identifier when it closes on the same line
      // and contains no other brackets; otherwise it is punctuation (e.g. arrays).
      const close = input.indexOf("]", i + 1);
      const newline = input.indexOf("\n", i + 1);
      const body = close === -1 ? "" : input.slice(i + 1, close);
      if (
        close !== -1 &&
        (newline === -1 || close < newline) &&
        body.length > 0 &&
        !/[[\],'"]/.test(body)
      ) {
        const prev = tokens.length ? tokens[tokens.length - 1] : undefined;
        const prevIsValue =
          prev && (prev.type === "word" || prev.type === "quoted-identifier" || prev.value === ")");
        if (!prevIsValue || /\s/.test(input[i - 1] ?? "")) {
          push("quoted-identifier", i, close + 1);
          continue;
        }
      }
    }

    if (DIGIT.test(ch) || (ch === "." && DIGIT.test(next ?? ""))) {
      const match = /^(0x[0-9a-fA-F]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/.exec(input.slice(i));
      const length = match ? match[0].length : 1;
      push("number", i, i + length);
      continue;
    }

    if (WORD_START.test(ch)) {
      let j = i + 1;
      while (j < input.length && WORD_PART.test(input[j])) j += 1;
      push("word", i, j);
      continue;
    }

    if (
      (ch === ":" || ch === "@" || ch === "?") &&
      next &&
      WORD_START.test(next) &&
      input[i - 1] !== ":"
    ) {
      let j = i + 1;
      while (j < input.length && WORD_PART.test(input[j])) j += 1;
      push("parameter", i, j);
      continue;
    }

    if (ch === ";") {
      push("semicolon", i, i + 1);
      continue;
    }

    if (PUNCTUATION.includes(ch)) {
      push("punctuation", i, i + 1);
      continue;
    }

    if (OPERATOR_CHARS.includes(ch)) {
      let j = i + 1;
      while (
        j < input.length &&
        OPERATOR_CHARS.includes(input[j]) &&
        !(input[j] === "-" && input[j + 1] === "-")
      ) {
        j += 1;
      }
      push("operator", i, j);
      continue;
    }

    push("operator", i, i + 1);
  }

  return tokens;
}

export function isTrivia(token: Token): boolean {
  return (
    token.type === "whitespace" || token.type === "line-comment" || token.type === "block-comment"
  );
}

export interface SqlStatement {
  text: string;
  start: number;
  end: number;
  tokens: Token[];
}

/** Split a script into statements on semicolons that are outside strings and comments. */
export function splitStatements(sql: string): SqlStatement[] {
  const tokens = tokenize(sql);
  const statements: SqlStatement[] = [];
  let current: Token[] = [];

  const flush = () => {
    const meaningful = current.filter((t) => !isTrivia(t));
    if (meaningful.length > 0) {
      const start = meaningful[0].start;
      const end = meaningful[meaningful.length - 1].end;
      statements.push({ text: sql.slice(start, end), start, end, tokens: meaningful });
    }
    current = [];
  };

  for (const token of tokens) {
    if (token.type === "semicolon") flush();
    else current.push(token);
  }
  flush();
  return statements;
}

/** Convert an absolute offset into a 1-based line/column pair. */
export function offsetToPosition(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lastBreak = -1;
  for (let i = 0; i < offset && i < text.length; i += 1) {
    if (text[i] === "\n") {
      line += 1;
      lastBreak = i;
    }
  }
  return { line, column: offset - lastBreak };
}

/** Upper-cased keyword words of a statement, ignoring trivia. */
export function keywordsOf(tokens: Token[]): string[] {
  return tokens.filter((t) => t.type === "word").map((t) => t.value.toUpperCase());
}
