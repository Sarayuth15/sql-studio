# SQL Studio

SQL Studio is a browser-based SQL developer toolkit. It helps you write, format, validate, analyze, generate and run SQL in one professional workspace — with **no database server, no account and no backend**. Everything runs in the browser, and saved work stays in the browser.

## Features

| Area                                     | What you get                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **SQL Editor** (`/editor`)               | Monaco editor with syntax highlighting, autocomplete (keywords, data types, tables and columns of the sample database), line numbers, code folding, find & replace, multiple persistent tabs (double-click to rename), light/dark editor themes, keyboard shortcuts, format, live validation with problem markers, clear, copy, download `.sql`, import `.sql`, save as snippet, run against the in-browser database with a resizable results panel, schema explorer and status bar. |
| **SQL Formatter** (`/formatter`)         | Format or minify; indentation (2/4 spaces, tabs); keyword case (upper/lower/preserve); AND/OR line breaks; blank lines between statements; inline expression width; leading or trailing commas; dense operators; side-by-side preview; copy, download, open in editor, import; reset. Options validated with Zod + React Hook Form.                                                                                                                                                  |
| **Query Builder** (`/query-builder`)     | Visual SELECT builder: table + alias, columns with aggregates and aliases, INNER / LEFT / RIGHT / FULL OUTER / CROSS joins, WHERE with AND/OR and nested groups, GROUP BY, HAVING, ORDER BY, LIMIT/OFFSET, DISTINCT, identifier quoting. Dialect-specific pagination (`LIMIT/OFFSET`, `TOP`, `OFFSET … FETCH`). Switch to SQL-editor mode, open in the editor, or run on the sample data. Schema source: the playground database or any saved Schema Designer project.               |
| **SQL Generator** (`/generator`)         | Validated forms for CREATE/DROP DATABASE, CREATE/ALTER/DROP/TRUNCATE TABLE, SELECT, INSERT, UPDATE, DELETE, PRIMARY KEY, FOREIGN KEY, UNIQUE, INDEX, CHECK and NOT NULL, for every dialect, with clear errors when a dialect does not support a statement. UPDATE/DELETE without WHERE require explicit confirmation.                                                                                                                                                                |
| **Schema Designer** (`/schema-designer`) | Create/rename tables; add/remove columns; names, data types per dialect, length/precision, primary keys, nullability, defaults (value or expression), auto increment, unique columns, multi-column unique constraints, indexes, check constraints and foreign-key relationships with ON DELETE/UPDATE. Draggable diagram. DDL generation (dependency-ordered, optional DROP and IF NOT EXISTS). Export/import JSON, export SQL. Autosaved to IndexedDB.                              |
| **Query Analyzer** (`/analyzer`)         | Splits scripts into statements, identifies statement types, lists referenced tables/columns (when the dialect parser can read the statement), and flags SELECT \*, UPDATE/DELETE without WHERE, DROP/TRUNCATE, `= NULL`, leading-wildcard LIKE, implicit cross joins, NOT IN with subqueries, UNION vs UNION ALL, ORDER BY ordinals and schema changes. Shows heuristic complexity metrics. It never executes SQL.                                                                   |
| **Playground** (`/playground`)           | Real SQLite engine compiled to WebAssembly (sql.js) with sample tables `users`, `employees`, `departments`, `products`, `orders`, `customers`. Run SQL, see results and execution time, clear errors, export CSV/JSON, query history, reset database, empty database, load the four sample projects, import `.sql` (never auto-run), export the database as `.sqlite`. Confirms before UPDATE/DELETE/DROP/TRUNCATE/ALTER.                                                            |
| **Snippets** (`/snippets`)               | Create, edit, delete, search (title, description, SQL, tags), folders, tags, favorites, copy, open in editor, import/export JSON. Stored in IndexedDB.                                                                                                                                                                                                                                                                                                                               |
| **Learning Center** (`/learning`)        | 17 original lessons (Introduction → Database Normalization), each with explanation, example SQL, expected result, and a practice exercise that is run and checked automatically on a fresh copy of the sample database. Progress is saved locally.                                                                                                                                                                                                                                   |
| **Dashboard** (`/dashboard`)             | Counts of saved work, tool shortcuts, recent snippets and queries, and the four sample projects (open script in editor or load into the playground).                                                                                                                                                                                                                                                                                                                                 |
| **Settings** (`/settings`)               | Theme, editor theme, default dialect, font size, tab size, keyword case, word wrap, minimap, destructive-statement confirmation; full backup export/import; delete all saved data.                                                                                                                                                                                                                                                                                                   |
| **About** (`/about`)                     | Privacy model, dialect support matrix and known limitations.                                                                                                                                                                                                                                                                                                                                                                                                                         |

### Sample projects

1. **Employee Management** – departments, employees (self-referencing managers), projects, assignments.
2. **E-commerce** – customers, categories, products, orders, order items, payments.
3. **Library Management** – authors, books, members, loans.
4. **School Management** – teachers, students, courses, enrollments.

Each includes table definitions, relationships, sample `INSERT` statements, example `SELECT` queries and `JOIN` examples. Load them from the Dashboard, the Playground or the Schema Designer.

## Technology stack

- **Next.js 16** (App Router, Turbopack, Cache Components) · **React 19** · **TypeScript** (strict)
- **Tailwind CSS 4** · **shadcn/ui** components (Radix UI) · **Lucide React**
- **Monaco Editor** (`@monaco-editor/react`, served locally from `public/vendor/monaco`)
- **sql-formatter** (formatting) · **node-sql-parser** (per-dialect parsing) · **sql.js** (SQLite/WebAssembly)
- **Dexie** (IndexedDB) · **Zod** · **React Hook Form**
- **Vitest** + **React Testing Library** + `fake-indexeddb` · **Playwright**
- **ESLint** (eslint-config-next) · **Prettier** · **npm**

## Requirements

- Node.js **20.19+** (tested with Node 22)
- npm 10+
- A modern browser with WebAssembly and IndexedDB (Chrome, Edge, Firefox, Safari)

No database server and no environment variables are required.

## Installation

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

`npm install` runs `scripts/copy-assets.mjs` (postinstall), which copies the Monaco editor and the sql.js WebAssembly binary into `public/vendor/`. The same script runs before `dev` and `build`, so the app never loads code from a CDN. `public/vendor/` is generated and git-ignored.

## Development commands

| Command                                   | Description                                            |
| ----------------------------------------- | ------------------------------------------------------ |
| `npm run dev`                             | Start the development server                           |
| `npm run build`                           | Production build                                       |
| `npm start`                               | Serve the production build                             |
| `npm run typecheck`                       | TypeScript type checking (`tsc --noEmit`)              |
| `npm run lint`                            | ESLint                                                 |
| `npm run format` / `npm run format:check` | Prettier write / check                                 |
| `npm test`                                | Vitest unit and component tests                        |
| `npm run test:e2e`                        | Playwright end-to-end tests (needs a production build) |
| `npm run check`                           | typecheck + lint + format check + unit tests + build   |

## Build

```bash
npm run build
npm start
```

All routes are prerendered as static pages; every SQL feature runs client-side.

## Testing

```bash
npm test                         # unit + component tests (Vitest, jsdom, fake-indexeddb, real sql.js)
npx playwright install chromium  # once, downloads the test browser
npm run build
npm run test:e2e                 # starts `next start` on port 3100 and runs the workflows
```

If you already have Chrome/Chromium installed you can skip the download:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/google-chrome npm run test:e2e
```

Unit tests cover the lexer, formatting and minifying, identifier quoting and literals, validation, query analysis, the query builder, every generator and its dialect variants, schema DDL (including executing generated DDL and sample data in SQLite), schema JSON import/export, snippet/folder/tab/history storage, backups, file import validation, CSV/JSON export, the playground engine, and every lesson's example and solution. Playwright covers: opening the editor, writing and formatting SQL, validation, exporting a `.sql` file, saving and reopening a snippet after reload, building and running a SELECT, generating CREATE TABLE in two dialects, executing a sample query and exporting JSON, destructive-statement confirmation, loading a sample project and resetting, schema export, every route without console errors, dark theme persistence, the mobile navigation drawer, the analyzer and a learning exercise.

## Project structure

```
scripts/copy-assets.mjs        Copies Monaco + sql.js wasm into public/vendor
src/
  app/                         Routes (App Router)
    (marketing)/page.tsx       Landing page "/"
    (studio)/                  App shell + all tool routes
  components/
    ui/                        shadcn/ui components
    layout/                    Sidebar, top bar, status bar, theme
    common/                    Results table, code block, dialogs, selects…
  config/                      Dialect definitions, navigation
  features/
    editor/                    Monaco wrapper, tabs, workspace
    formatter/  query-builder/  generator/  schema-designer/
    analyzer/   playground/     snippets/   learning/
    samples/  dashboard/  settings/
  hooks/                       Preferences, theme, validation, storage…
  lib/
    sql/                       lexer, formatter, parser, validator, analyzer, identifiers, conditions
    db.ts                      Dexie database
    preferences.ts backup.ts utils.ts
  schemas/                     Zod schemas (generators, schema projects, snippets)
  types/  utils/               Shared types, file + export helpers
tests/
  unit/                        Vitest + React Testing Library
  e2e/                         Playwright
```

SQL generation (`features/generator/generators.ts`, `features/query-builder/build-query.ts`, `features/schema-designer/ddl.ts`), formatting (`lib/sql/formatter.ts`), parsing/analysis (`lib/sql/parser.ts`, `validator.ts`, `analyzer.ts`), browser execution (`features/playground/engine.ts`), persistence (`lib/db.ts` + repositories) and validation schemas (`schemas/`) are plain TypeScript modules separate from the UI.

## Supported SQL dialects

| Dialect      | Formatting                  | Parser (validation, tables/columns) | Generation & pagination                          |
| ------------ | --------------------------- | ----------------------------------- | ------------------------------------------------ |
| PostgreSQL   | sql-formatter `postgresql`  | node-sql-parser (subset)            | `LIMIT/OFFSET`, `"quotes"`, identity columns     |
| MySQL        | sql-formatter `mysql`       | node-sql-parser (subset)            | `LIMIT/OFFSET`, `` `quotes` ``, `AUTO_INCREMENT` |
| SQL Server   | sql-formatter `transactsql` | node-sql-parser (subset)            | `TOP` / `OFFSET … FETCH`, `[quotes]`, `IDENTITY` |
| SQLite       | sql-formatter `sqlite`      | node-sql-parser (subset)            | `LIMIT/OFFSET`, `"quotes"`, `AUTOINCREMENT`      |
| Standard SQL | sql-formatter `sql`         | none (lexical checks only)          | `OFFSET … FETCH FIRST`, `"quotes"`               |

The dialect selector affects formatting, generation, data-type lists, pagination, identifier quoting and feature checks. SQL Studio **does not claim full compatibility** with any dialect: the formatter and parser cover common syntax, and a parser warning means "the bundled parser could not read this", not "this SQL is invalid". Unsupported features are never silently converted — the app shows an error or a warning (e.g. `TRUNCATE` in SQLite, `FULL OUTER JOIN` in MySQL, `IF NOT EXISTS` in SQL Server). SQL is not translated between dialects automatically.

## SQL Playground limitations

- The engine is **SQLite 3 (sql.js / WebAssembly)** running in the page. Queries in the Editor, Playground, Query Builder and Learning Center all execute on SQLite, so PostgreSQL/MySQL/SQL Server-specific syntax may fail there.
- The playground database lives **in memory** and resets on page reload. Use "Export .sqlite" to keep a copy.
- Result tables show up to 5,000 rows per statement; CSV/JSON exports contain the displayed rows.
- Statements run in order without an implicit transaction: if one fails, earlier statements in the same run remain applied.
- No real, remote or production database is ever contacted.

## Security and privacy

- No backend executes SQL; a Content-Security-Policy (`connect-src 'self'`) prevents requests to other origins.
- No credentials or connection strings are requested or stored.
- Imported `.sql`/`.json` files are type-, size- and content-checked; JSON is validated with Zod; imported SQL is never executed automatically.
- Query results and SQL are rendered as text (no `dangerouslySetInnerHTML` except the fixed theme bootstrap script).
- UPDATE/DELETE/DROP/TRUNCATE/ALTER in the playground require confirmation (configurable).
- Storage failures (e.g. private browsing) are reported, and the editor falls back to in-memory tabs.

## Deployment (Vercel)

1. Push the project to a Git repository and import it in Vercel (framework preset: **Next.js**).
2. Keep the defaults: install `npm install`, build `npm run build`.
3. No environment variables are needed.

The `postinstall`/`prebuild` script copies browser assets into `public/vendor` during the build. The app has no server-side state, no database and no filesystem persistence, so it also works on any static-capable Next.js host (`next start` or a container).

## How to add a new SQL dialect

1. Add its id to `DIALECT_IDS` in `src/types/sql.ts`.
2. Add a `DialectDefinition` in `src/config/dialects.ts`: label, sql-formatter language, node-sql-parser build (or `null`), Monaco language, identifier quotes, pagination style, auto-increment style, feature flags, data types and notes.
3. If node-sql-parser has a build for it, add a `case` in `loadBuild` in `src/lib/sql/parser.ts`.
4. Add dialect-specific keywords to `DIALECT_KEYWORDS` in `src/features/editor/monaco-setup.ts`.
5. Review the `switch (dialect)` branches in `src/features/generator/generators.ts`, `features/schema-designer/ddl.ts` (auto increment) and `features/query-builder/build-query.ts` (pagination) and add any special cases.
6. Add expectations for the new dialect to `tests/unit/generators.test.ts`, `query-builder.test.ts` and `identifiers.test.ts`, then run `npm run check`.

## Known limitations

- Execution is SQLite-only (see above); there is no connection to external databases by design.
- The Query Builder's SQL mode does not parse edited SQL back into the visual builder.
- Query complexity is a heuristic from the SQL text, not an execution plan.
- Monaco autocomplete knows the playground database's tables, not arbitrary schemas typed in the editor.
- The schema diagram supports dragging but not zooming.
- `package.json` overrides `dompurify` to `^3.5.1` so the npm dependency tree has no audit findings. Monaco's prebuilt browser bundle (served from `public/vendor/monaco`) still embeds DOMPurify 3.4.17. The advisories for that version (GHSA-qm7q-q8h9-jg8q, GHSA-hrxw-jjj6-2g2j) only affect the `SAFE_FOR_TEMPLATES` option, which the bundle never enables; upgrade `monaco-editor` when a release ships a newer DOMPurify. (Monaco 0.53, the version `npm audit fix --force` suggests, is not compatible with the AMD loader used here.)
