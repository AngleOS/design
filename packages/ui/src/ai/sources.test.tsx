// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Source, Sources, SourcesContent, SourcesTrigger } from "./sources.js";

describe("Sources", () => {
  it("folds the sources under how many there are until opened", async () => {
    render(
      <Sources>
        <SourcesTrigger count={2} />
        <SourcesContent>
          <Source href="https://lisbon.example/" title="Lisbon" detail="lisbon.example" />
          <Source
            href="/files/f1/content"
            download="report.pdf"
            title="report.pdf"
            detail="page 3"
          />
        </SourcesContent>
      </Sources>,
    );
    expect(screen.queryByRole("list", { name: "Sources" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Used 2 sources" }));

    const page = screen.getByRole("link", { name: "Lisbon lisbon.example" });
    expect(page).toHaveAttribute("href", "https://lisbon.example/");
    expect(page).toHaveAttribute("target", "_blank");
    const file = screen.getByRole("link", { name: "report.pdf page 3" });
    expect(file).toHaveAttribute("download", "report.pdf");
    expect(file).not.toHaveAttribute("target");
  });

  it("counts a single source", () => {
    render(
      <Sources>
        <SourcesTrigger count={1} />
      </Sources>,
    );
    expect(screen.getByRole("button", { name: "Used 1 source" })).toBeInTheDocument();
  });
});
