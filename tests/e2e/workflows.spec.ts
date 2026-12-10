import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { editorValue, typeInEditor, waitForEditor } from "./helpers";

test.describe("SQL Editor", () => {
  test("opens with a tab, runs the welcome query and shows results", async ({ page }) => {
    await page.goto("/editor");
    await waitForEditor(page);
    await expect(page.getByRole("tab", { name: "Welcome" })).toBeVisible();
    await page.getByRole("button", { name: "Run", exact: true }).click();
    const results = page.getByRole("table", { name: "Query results" });
    await expect(results).toBeVisible();
    await expect(results.getByRole("columnheader", { name: "orders" })).toBeVisible();
    await expect(page.getByText("SQLite engine: ready")).toBeVisible();
  });

  test("writes SQL in a new tab and formats it", async ({ page }) => {
    await page.goto("/editor");
    await waitForEditor(page);
    await page.getByRole("button", { name: "New tab" }).click();
    await expect(page.getByRole("tab", { name: "Query 2" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await typeInEditor(page, "select id, name from products where price > 20");
    await page.getByRole("button", { name: "Format" }).click();
    await expect
      .poll(() => editorValue(page))
      .toBe("SELECT\n  id,\n  name\nFROM\n  products\nWHERE\n  price > 20");
  });

  test("validates SQL and lists problems", async ({ page }) => {
    await page.goto("/editor");
    await waitForEditor(page);
    await typeInEditor(page, "SELECT (1 + 2");
    await page.keyboard.press("Delete"); // remove the bracket Monaco auto-closed
    await page.getByRole("tab", { name: /Problems/ }).click();
    await expect(page.getByText("Unclosed parenthesis.")).toBeVisible();
  });

  test("exports the tab as a .sql file", async ({ page }) => {
    await page.goto("/editor");
    await waitForEditor(page);
    await typeInEditor(page, "SELECT 42 AS answer;");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("Welcome.sql");
    const path = await download.path();
    expect(await readFile(path, "utf8")).toBe("SELECT 42 AS answer;");
  });
});

test.describe("Snippets", () => {
  test("saves a snippet from the editor and reopens it after a reload", async ({ page }) => {
    await page.goto("/editor");
    await waitForEditor(page);
    await typeInEditor(page, "SELECT name FROM customers;");
    await page.getByRole("button", { name: "Save snippet" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("Customer names");
    await dialog.getByLabel("Tags (comma separated)").fill("demo, customers");
    await dialog.getByRole("button", { name: "Save snippet" }).click();
    await expect(dialog).toBeHidden();

    await page.goto("/snippets");
    await expect(page.getByRole("heading", { name: "Customer names" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Customer names" })).toBeVisible();
    await page.getByLabel("Search snippets").fill("customers");
    await expect(page.getByRole("heading", { name: "Customer names" })).toBeVisible();

    await page.getByRole("button", { name: "Open in Editor" }).click();
    await expect(page).toHaveURL(/\/editor$/);
    await expect(page.getByRole("tab", { name: "Customer names" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect.poll(() => editorValue(page)).toBe("SELECT name FROM customers;");
  });
});

test.describe("Query Builder", () => {
  test("builds a SELECT query and runs it on sample data", async ({ page }) => {
    await page.goto("/query-builder");
    await expect(page.getByLabel("Select column status")).toBeVisible({ timeout: 30_000 });
    await page.getByLabel("Select column status").click();
    await page.getByLabel("Select column quantity").click();
    await page.getByRole("checkbox", { name: "DISTINCT" }).click();
    await page.getByLabel("LIMIT").fill("3");
    await expect
      .poll(() => editorValue(page, "query-builder-output"))
      .toBe("SELECT DISTINCT status, quantity\nFROM orders\nLIMIT 3;");
    await page.getByRole("button", { name: "Run on sample data" }).click();
    await expect(page.getByRole("table", { name: "Query results" }).getByRole("row")).toHaveCount(
      4,
    );
  });
});

test.describe("SQL Generator", () => {
  test("generates a CREATE TABLE statement for different dialects", async ({ page }) => {
    await page.goto("/generator");
    await expect(page.getByRole("heading", { name: "CREATE TABLE" })).toBeVisible();
    const table = page.getByLabel("Table", { exact: true });
    await table.fill("customer_archive");
    const output = page.getByLabel("Generated SQL");
    await expect(output).toContainText("CREATE TABLE customer_archive (");
    await expect(output).toContainText("GENERATED BY DEFAULT AS IDENTITY");

    await page.getByLabel("Dialect").click();
    await page.getByRole("option", { name: "MySQL" }).click();
    await expect(output).toContainText("AUTO_INCREMENT");

    await table.fill("bad name");
    await expect(page.getByText(/Use name or schema.name/).first()).toBeVisible();
  });
});

test.describe("Playground", () => {
  test("executes a sample query and exports results", async ({ page }) => {
    await page.goto("/playground");
    await waitForEditor(page);
    await page.getByRole("tab", { name: "Queries" }).click();
    await page.getByRole("button", { name: "All products" }).click();
    await page.getByRole("button", { name: "Run", exact: true }).click();
    const results = page.getByRole("table", { name: "Query results" });
    await expect(results.getByRole("row")).toHaveCount(9);
    await expect(results.getByRole("row").nth(1)).toContainText("27-inch Monitor");
    await expect(page.getByText(/Success · .* · 8 rows/)).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "JSON" }).click();
    const download = await downloadPromise;
    const json = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(json).toHaveLength(8);
    expect(json[0]).toMatchObject({ name: "27-inch Monitor", category: "Displays" });
  });

  test("asks before running destructive SQL and shows errors", async ({ page }) => {
    await page.goto("/playground");
    await waitForEditor(page);
    await typeInEditor(page, "DELETE FROM orders");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("Run statements that change data?");
    await dialog.getByRole("button", { name: "Cancel" }).click();

    await typeInEditor(page, "SELECT * FROM missing_table");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "no such table: missing_table" }),
    ).toBeVisible();
  });

  test("loads a sample project from the dashboard and resets the sample database", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await page
      .getByTestId("sample-library")
      .getByRole("button", { name: "Load into Playground" })
      .click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Load project" }).click();
    await expect(page).toHaveURL(/\/playground$/);
    const schema = page.getByRole("list", { name: "Database schema" });
    await expect(schema.getByText("books", { exact: true })).toBeVisible();
    await expect(schema.getByText("loans", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Reset database" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Reset" }).click();
    await expect(schema.getByText("employees", { exact: true })).toBeVisible();
    await expect(schema.getByText("books", { exact: true })).toBeHidden();
  });
});

test.describe("Schema Designer", () => {
  test("opens a sample, generates DDL and exports JSON and SQL", async ({ page }) => {
    await page.goto("/schema-designer");
    await page.getByLabel("Open a sample project").click();
    await page.getByRole("option", { name: "School Management Database" }).click();
    await expect(page.getByLabel("Project name")).toHaveValue("School Management Database");
    await expect(page.getByText("Saved locally")).toBeVisible();
    await page.getByRole("tab", { name: "SQL & export" }).click();
    await expect(page.getByLabel("Generated DDL")).toContainText("CREATE TABLE enrollments (");

    const jsonDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export JSON" }).click();
    const json = JSON.parse(await readFile(await (await jsonDownload).path(), "utf8"));
    expect(json.format).toBe("sql-studio-schema");
    expect(json.project.tables).toHaveLength(4);

    const sqlDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export SQL" }).click();
    expect(await readFile(await (await sqlDownload).path(), "utf8")).toContain("FOREIGN KEY");
  });
});

test.describe("Every route", () => {
  const routes = [
    "/",
    "/dashboard",
    "/editor",
    "/formatter",
    "/query-builder",
    "/generator",
    "/schema-designer",
    "/analyzer",
    "/playground",
    "/snippets",
    "/learning",
    "/settings",
    "/about",
  ];
  for (const route of routes) {
    test(`${route} renders without console errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("main")).toBeVisible();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(500);
      expect(errors).toEqual([]);
    });
  }
});

test.describe("Themes and layout", () => {
  test("switches to dark theme and remembers it", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Change theme" }).click();
    await page.getByRole("menuitem", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("uses a navigation drawer on small screens", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "Learning Center" }).click();
    await expect(page).toHaveURL(/\/learning$/);
  });
});

test.describe("Analyzer and Learning Center", () => {
  test("flags UPDATE without WHERE", async ({ page }) => {
    await page.goto("/analyzer");
    await expect(page.getByText("UPDATE without WHERE")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("SELECT * usage").first()).toBeVisible();
  });

  test("runs a lesson exercise and checks the answer", async ({ page }) => {
    await page.goto("/learning");
    await waitForEditor(page);
    await typeInEditor(page, "SELECT 'SQL Studio' AS app_name;");
    await page.getByRole("button", { name: "Run & check" }).click();
    await expect(page.getByText("Correct! Your result matches the expected output.")).toBeVisible();
    await expect(page.getByText("1 of 17 completed")).toBeVisible();
  });
});
