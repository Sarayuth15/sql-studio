import initSqlJs from "sql.js";
import { PlaygroundEngine } from "@/features/playground/engine";

/** Node-side engine backed by the real sql.js WebAssembly build. */
export async function createTestEngine(): Promise<PlaygroundEngine> {
  const engine = new PlaygroundEngine(() => initSqlJs());
  await engine.init();
  return engine;
}
