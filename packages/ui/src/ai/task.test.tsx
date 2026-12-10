// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { PenLine, Search } from "lucide-react";
import { describe, expect, it } from "vitest";
import { Task, TaskItem } from "./task.js";

describe("Task", () => {
  it("lists its items until folded away", async () => {
    render(
      <Task icon={Search} title="Round 1: 2 searches planned">
        <TaskItem>Searched “a”: 3 results</TaskItem>
        <TaskItem>Search for “b” failed</TaskItem>
      </Task>,
    );
    const items = screen.getByRole("list", { name: "Round 1: 2 searches planned" });
    expect(items).toHaveTextContent("Searched “a”: 3 results");
    expect(items).toHaveTextContent("Search for “b” failed");

    await userEvent.click(screen.getByRole("button", { name: "Round 1: 2 searches planned" }));

    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("is a plain line when it has no items", () => {
    render(<Task icon={PenLine} title="Writing the report from 1 source" />);

    expect(screen.getByText("Writing the report from 1 source")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
