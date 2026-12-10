import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MessageList } from "@/components/common/messages";
import { ResultsView } from "@/components/common/results-view";
import { SqlCodeBlock } from "@/components/common/sql-code-block";
import { ProblemsList } from "@/features/editor/problems-list";
import type { ExecutionResult } from "@/features/playground/engine";

const result: ExecutionResult = {
  ok: true,
  durationMs: 1.234,
  rowsModified: 0,
  error: null,
  results: [
    {
      columns: ["id", "name", "note"],
      rows: [
        [1, "Ann", null],
        [2, "<b>Bob</b>", "x"],
      ],
      totalRows: 2,
      truncated: false,
    },
  ],
};

describe("ResultsView", () => {
  it("shows an empty state before running", () => {
    render(<ResultsView result={null} />);
    expect(screen.getByText("Run a query to see results here.")).toBeInTheDocument();
  });

  it("renders rows, NULLs and the row count", () => {
    render(<ResultsView result={result} />);
    const table = screen.getByRole("table", { name: "Query results" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((h) => h.textContent),
    ).toEqual(["#", "id", "name", "note"]);
    expect(within(table).getByText("NULL")).toBeInTheDocument();
    expect(screen.getByText(/Success · 1.2 ms · 2 rows/)).toBeInTheDocument();
  });

  it("renders values as text, never as HTML", () => {
    const { container } = render(<ResultsView result={result} />);
    expect(screen.getByText("<b>Bob</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
  });

  it("shows errors clearly", () => {
    render(
      <ResultsView result={{ ...result, ok: false, results: [], error: "no such table: nope" }} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("no such table: nope");
  });

  it("exports the current result as CSV", async () => {
    const createObjectURL = vi.fn(() => "blob:test");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<ResultsView result={result} fileBase="people" />);
    await userEvent.click(screen.getByRole("button", { name: /CSV/ }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0];
    expect(await blob.text()).toBe("id,name,note\r\n1,Ann,\r\n2,<b>Bob</b>,x\r\n");
    click.mockRestore();
  });
});

describe("SqlCodeBlock", () => {
  it("highlights keywords without injecting markup from the SQL", () => {
    const { container } = render(
      <SqlCodeBlock sql={"SELECT '<img src=x onerror=alert(1)>' AS x"} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("SELECT")).toHaveClass("text-primary");
  });
});

describe("MessageList and ProblemsList", () => {
  it("lists errors and warnings", () => {
    render(<MessageList errors={["Bad thing"]} warnings={["Careful", "Also careful"]} />);
    expect(screen.getByText("Cannot generate SQL")).toBeInTheDocument();
    expect(screen.getByText("2 warnings")).toBeInTheDocument();
  });

  it("renders nothing without messages", () => {
    const { container } = render(<MessageList />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows diagnostics with positions", () => {
    render(
      <ProblemsList
        checked
        diagnostics={[
          {
            message: "Unclosed parenthesis.",
            severity: "error",
            line: 3,
            column: 7,
            source: "lexer",
          },
        ]}
      />,
    );
    expect(screen.getByText("Unclosed parenthesis.")).toBeInTheDocument();
    expect(screen.getByText("Ln 3, Col 7")).toBeInTheDocument();
  });
});
