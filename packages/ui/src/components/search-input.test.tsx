import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SearchInput } from "./search-input.js";

function Search({ initial = "" }: { initial?: string }) {
  const [query, setQuery] = useState(initial);
  return <SearchInput label="Search items" value={query} onValueChange={setQuery} />;
}

describe("SearchInput", () => {
  it("asks a phone for a Search key and leaves the query as typed", () => {
    render(<Search />);
    const box = screen.getByRole("searchbox", { name: "Search items" });
    expect(box).toHaveAttribute("enterkeyhint", "search");
    expect(box).toHaveAttribute("autocapitalize", "off");
    expect(box).toHaveAttribute("autocorrect", "off");
    expect(box).toHaveAttribute("spellcheck", "false");
  });

  it("is a search box named and filled in by its label", async () => {
    render(<Search />);
    const box = screen.getByRole("searchbox", { name: "Search items" });
    expect(box).toHaveAttribute("placeholder", "Search items");
    await userEvent.type(box, "rome");
    expect(box).toHaveValue("rome");
  });

  it("offers a clear button only once there is a query", async () => {
    render(<Search />);
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox"), "r");
    expect(screen.getByRole("button", { name: "Clear search" })).toBeInTheDocument();
  });

  it("clears with its button and keeps the focus in the box", async () => {
    render(<Search initial="rome" />);
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    const box = screen.getByRole("searchbox");
    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
  });

  it("clears with Escape", async () => {
    render(<Search initial="rome" />);
    await userEvent.type(screen.getByRole("searchbox"), "{Escape}");
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });
});
