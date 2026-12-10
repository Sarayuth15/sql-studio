import { createId, getDb, withStorage, type HistoryRecord } from "@/lib/db";

export const MAX_HISTORY = 200;

export async function addHistory(entry: Omit<HistoryRecord, "id" | "executedAt">): Promise<void> {
  const db = getDb();
  await withStorage("save query history", async () => {
    await db.history.add({
      ...entry,
      sql: entry.sql.slice(0, 20_000),
      id: createId(),
      executedAt: Date.now(),
    });
    const count = await db.history.count();
    if (count > MAX_HISTORY) {
      const oldest = await db.history
        .orderBy("executedAt")
        .limit(count - MAX_HISTORY)
        .primaryKeys();
      await db.history.bulkDelete(oldest);
    }
  });
}

export async function clearHistory(): Promise<void> {
  await withStorage("clear query history", () => getDb().history.clear());
}
