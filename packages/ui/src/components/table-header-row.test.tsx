import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TableHeaderRow, type TableHeaderColumnInput } from "./table-header-row.js";

function renderInTable(ui: React.ReactNode) {
  return render(
    <table>
      {ui}
      <tbody>
        <tr>
          <td>Row value</td>
        </tr>
      </tbody>
    </table>,
  );
}

describe("TableHeaderRow", () => {
  it("renders thead, tr, and scope=col th cells for string column labels", () => {
    const { container } = renderInTable(
      <TableHeaderRow columns={["Time", "Who", "What", "Of", "Detail"]} />,
    );

    const thead = container.querySelector("thead");
    const row = thead?.querySelector("tr");
    const headers = screen.getAllByRole("columnheader");

    expect(thead).toHaveAttribute("data-slot", "table-header-row");
    expect(row).toHaveAttribute("data-slot", "table-row");
    expect(headers).toHaveLength(5);
    expect(headers.map((h) => h.textContent)).toEqual(["Time", "Who", "What", "Of", "Detail"]);
    for (const header of headers) {
      expect(header).toHaveAttribute("scope", "col");
      expect(header).toHaveAttribute("data-slot", "table-head");
      expect(header).toHaveAttribute("data-align", "left");
      expect(header).toHaveClass("text-left");
      expect(header).not.toHaveAttribute("data-sr-only");
    }
  });

  it("applies left, center, and right alignment classes and data attributes", () => {
    const columns: readonly TableHeaderColumnInput[] = [
      "Model",
      { label: "Tier", align: "center" },
      { label: "In, $/1M", align: "right" },
      { label: "Region", align: "left" },
    ];
    renderInTable(<TableHeaderRow columns={columns} />);

    const model = screen.getByRole("columnheader", { name: "Model" });
    const tier = screen.getByRole("columnheader", { name: "Tier" });
    const price = screen.getByRole("columnheader", { name: "In, $/1M" });
    const region = screen.getByRole("columnheader", { name: "Region" });

    expect(model).toHaveAttribute("data-align", "left");
    expect(model).toHaveClass("text-left");

    expect(tier).toHaveAttribute("data-align", "center");
    expect(tier).toHaveClass("text-center");

    expect(price).toHaveAttribute("data-align", "right");
    expect(price).toHaveClass("text-right");

    expect(region).toHaveAttribute("data-align", "left");
    expect(region).toHaveClass("text-left");
  });

  it("renders screen-reader-only headers with sr-only spans at any column position", () => {
    renderInTable(
      <TableHeaderRow
        columns={[
          { label: "Metric", srOnly: true },
          { label: "This month", align: "right" },
          { label: "Actions", srOnly: true },
        ]}
      />,
    );

    const metric = screen.getByRole("columnheader", { name: "Metric" });
    const thisMonth = screen.getByRole("columnheader", { name: "This month" });
    const actions = screen.getByRole("columnheader", { name: "Actions" });

    expect(metric).toHaveAttribute("data-sr-only", "true");
    expect(metric).toHaveClass("relative");
    expect(metric.querySelector("span.sr-only")).toHaveTextContent("Metric");

    expect(thisMonth).not.toHaveAttribute("data-sr-only");
    expect(thisMonth).not.toHaveClass("relative");
    expect(thisMonth.querySelector("span.sr-only")).toBeNull();

    expect(actions).toHaveAttribute("data-sr-only", "true");
    expect(actions).toHaveClass("relative");
    expect(actions.querySelector("span.sr-only")).toHaveTextContent("Actions");
  });

  it("supports ReactNode labels, explicit keys, and duplicate string labels without key warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      renderInTable(
        <TableHeaderRow
          columns={[
            "Count",
            "Count",
            { key: "cost", label: <span>Cost (USD)</span>, align: "right" },
            { label: <span>Notes</span> },
          ]}
        />,
      );

      const headers = screen.getAllByRole("columnheader");
      expect(headers).toHaveLength(4);
      expect(headers.map((h) => h.textContent)).toEqual(["Count", "Count", "Cost (USD)", "Notes"]);
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("merges className, rowClassName, headClassName, per-column className, and thead props", () => {
    const { container } = renderInTable(
      <TableHeaderRow
        id="runs-head"
        aria-label="Run columns"
        className="bg-muted/40"
        rowClassName="border-b-2"
        headClassName="px-3 text-muted-foreground"
        columns={[
          "When",
          { label: "Status", className: "px-4 text-foreground" },
        ]}
      />,
    );

    const thead = container.querySelector("thead");
    const row = thead?.querySelector("tr");
    const when = screen.getByRole("columnheader", { name: "When" });
    const status = screen.getByRole("columnheader", { name: "Status" });

    expect(thead).toHaveAttribute("id", "runs-head");
    expect(thead).toHaveAttribute("aria-label", "Run columns");
    expect(thead).toHaveClass("bg-muted/40");
    expect(thead).not.toHaveClass("[&_tr]:border-b");
    expect(thead).not.toHaveClass("[&_tr]:border-border");
    expect(row).toHaveClass("border-b-2");
    expect(row).not.toHaveClass("border-b");

    expect(when).toHaveClass("px-3", "text-muted-foreground");
    expect(when).not.toHaveClass("px-2");

    expect(status).toHaveClass("px-4", "text-foreground");
    expect(status).not.toHaveClass("px-3");
    expect(status).not.toHaveClass("text-muted-foreground");
  });

  it("handles an empty columns list cleanly", () => {
    const { container } = renderInTable(<TableHeaderRow columns={[]} />);
    expect(container.querySelector("thead tr")).not.toBeNull();
    expect(container.querySelectorAll("th")).toHaveLength(0);
  });

  it("renders valid server markup via renderToStaticMarkup", () => {
    const html = renderToStaticMarkup(
      <table>
        <TableHeaderRow
          columns={[
            "When",
            { label: "Took", align: "right" },
            { label: "Links", srOnly: true },
          ]}
        />
      </table>,
    );

    expect(html).toContain('<thead data-slot="table-header-row"');
    expect(html).toContain('<tr data-slot="table-row"');
    expect(html).toContain('<th scope="col" data-slot="table-head" data-align="left"');
    expect(html).toContain('<th scope="col" data-slot="table-head" data-align="right"');
    expect(html).toContain('data-sr-only="true"');
    expect(html).toContain('<span class="sr-only">Links</span>');
  });
});
