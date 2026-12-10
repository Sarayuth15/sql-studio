import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SqlStudioDatabase, setDbForTesting } from "@/lib/db";
import * as repo from "@/features/snippets/repository";
import {
  closeTab,
  createTab,
  getActiveTabId,
  listTabs,
  openInEditor,
  updateTab,
} from "@/features/editor/tabs-repository";
import { addHistory, MAX_HISTORY } from "@/features/playground/history";

let db: SqlStudioDatabase;

beforeEach(async () => {
  db = new SqlStudioDatabase(`test-${Math.random()}`);
  setDbForTesting(db);
});

afterEach(async () => {
  await db.delete();
  setDbForTesting(null);
});

describe("snippet storage", () => {
  it("creates, edits, favorites and deletes snippets", async () => {
    const created = await repo.createSnippet({
      title: "Top customers",
      sql: "SELECT 1",
      dialect: "postgresql",
      tags: ["Reports", "reports", " sales "],
    });
    expect(created.tags).toEqual(["reports", "sales"]);

    const updated = await repo.updateSnippet(created.id, { title: "Best customers" });
    expect(updated.title).toBe("Best customers");
    expect(updated.updatedAt).toBeGreaterThanOrEqual(created.updatedAt);

    await repo.toggleFavorite(created.id);
    expect((await db.snippets.get(created.id))?.favorite).toBe(true);

    await repo.deleteSnippet(created.id);
    expect(await repo.listSnippets()).toEqual([]);
  });

  it("validates snippet input", async () => {
    await expect(
      repo.createSnippet({ title: "", sql: "SELECT 1", dialect: "mysql" }),
    ).rejects.toThrow();
    await expect(
      repo.createSnippet({ title: "x", sql: "SELECT 1", dialect: "oracle" as never }),
    ).rejects.toThrow();
  });

  it("searches by text, folder, tag and favorite", async () => {
    const folder = await repo.createFolder("Reports");
    await repo.createSnippet({
      title: "Revenue",
      sql: "SELECT SUM(total) FROM orders",
      dialect: "mysql",
      folderId: folder.id,
      tags: ["finance"],
      favorite: true,
    });
    await repo.createSnippet({
      title: "Users",
      description: "active accounts",
      sql: "SELECT * FROM users",
      dialect: "mysql",
    });
    const all = await repo.listSnippets();
    expect(repo.filterSnippets(all, { query: "orders" }).map((s) => s.title)).toEqual(["Revenue"]);
    expect(repo.filterSnippets(all, { query: "ACTIVE" }).map((s) => s.title)).toEqual(["Users"]);
    expect(repo.filterSnippets(all, { folderId: folder.id })).toHaveLength(1);
    expect(repo.filterSnippets(all, { folderId: null })).toHaveLength(1);
    expect(repo.filterSnippets(all, { tag: "finance" })).toHaveLength(1);
    expect(repo.filterSnippets(all, { favoritesOnly: true })).toHaveLength(1);
  });

  it("moves snippets to Unfiled when their folder is deleted", async () => {
    const folder = await repo.createFolder("Temp");
    const snippet = await repo.createSnippet({
      title: "a",
      sql: "SELECT 1",
      dialect: "sqlite",
      folderId: folder.id,
    });
    await repo.renameFolder(folder.id, "Renamed");
    expect((await repo.listFolders())[0].name).toBe("Renamed");
    await repo.deleteFolder(folder.id);
    expect((await db.snippets.get(snippet.id))?.folderId).toBeNull();
  });

  it("exports and re-imports snippets with folders", async () => {
    const folder = await repo.createFolder("Shared");
    await repo.createSnippet({
      title: "One",
      sql: "SELECT 1",
      dialect: "sqlite",
      folderId: folder.id,
      tags: ["x"],
    });
    const exported = JSON.parse(JSON.stringify(await repo.exportSnippets()));

    const summary = await repo.importSnippets(exported);
    expect(summary).toEqual({ imported: 1, foldersCreated: 0 }); // folder matched by name
    const all = await repo.listSnippets();
    expect(all).toHaveLength(2);
    expect(new Set(all.map((s) => s.id)).size).toBe(2);
    expect(all.every((s) => s.folderId === folder.id)).toBe(true);
  });

  it("rejects invalid import files", async () => {
    await expect(
      repo.importSnippets({ format: "sql-studio-snippets", version: 2 }),
    ).rejects.toThrow(/not a valid SQL Studio snippet file/);
    await expect(
      repo.importSnippets({
        format: "sql-studio-snippets",
        version: 1,
        exportedAt: "x",
        folders: [],
        snippets: [{ title: "x" }],
      }),
    ).rejects.toThrow();
  });
});

describe("editor tab storage", () => {
  it("creates, updates, activates and closes tabs", async () => {
    const a = await createTab({ dialect: "postgresql" });
    const b = await openInEditor({ title: "From builder", sql: "SELECT 2", dialect: "mysql" });
    expect(await getActiveTabId()).toBe(b.id);
    await updateTab(a.id, { sql: "SELECT 1" });
    expect((await listTabs()).map((t) => t.sql)).toEqual(["SELECT 1", "SELECT 2"]);
    expect(await closeTab(b.id)).toBe(a.id);
    expect(await closeTab(a.id)).toBeNull();
  });
});

describe("history storage", () => {
  it("keeps only the most recent entries", async () => {
    for (let i = 0; i < MAX_HISTORY + 5; i += 1) {
      await addHistory({
        sql: `SELECT ${i}`,
        source: "playground",
        durationMs: 1,
        ok: true,
        error: null,
        rowCount: 1,
      });
    }
    expect(await db.history.count()).toBe(MAX_HISTORY);
  });
});
