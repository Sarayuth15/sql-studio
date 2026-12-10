// Copies browser assets that SQL Studio serves from its own origin:
//   - Monaco Editor (AMD build) -> public/vendor/monaco/vs
//   - sql.js WebAssembly binary -> public/vendor/sqljs
// Serving these locally means the app never loads code from a CDN and never
// sends SQL anywhere. The copied files are generated and are git-ignored.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Some packages hide package.json behind "exports", so resolve by walking up
// node_modules folders instead of using require.resolve.
function pkgDir(name) {
  let dir = root;
  for (;;) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return candidate;
    const parent = dirname(dir);
    if (parent === dir) throw new Error(`Package not found: ${name}`);
    dir = parent;
  }
}

function copyMonaco() {
  const version = JSON.parse(
    readFileSync(join(pkgDir("monaco-editor"), "package.json"), "utf8"),
  ).version;
  const target = join(root, "public", "vendor", "monaco");
  const marker = join(target, ".version");
  if (existsSync(marker) && readFileSync(marker, "utf8") === version) return false;
  // Remove files from a previous Monaco version before copying the new one.
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(join(pkgDir("monaco-editor"), "min", "vs"), join(target, "vs"), { recursive: true });
  writeFileSync(marker, version);
  return true;
}

function copySqlJs() {
  const target = join(root, "public", "vendor", "sqljs");
  mkdirSync(target, { recursive: true });
  for (const file of ["sql-wasm-browser.wasm", "sql-wasm.wasm"]) {
    cpSync(join(pkgDir("sql.js"), "dist", file), join(target, file));
  }
}

try {
  const copied = copyMonaco();
  copySqlJs();
  console.log(`[copy-assets] Monaco ${copied ? "copied" : "up to date"}, sql.js wasm copied.`);
} catch (error) {
  console.error("[copy-assets] Failed to copy browser assets:", error);
  process.exit(1);
}
