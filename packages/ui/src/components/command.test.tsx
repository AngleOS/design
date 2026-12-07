import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Command, CommandDialog, CommandInput } from "./command.js";

function dialog(open: boolean) {
  return (
    <CommandDialog open={open} title="Attach from your files" description="Pick a file">
      <Command>
        <CommandInput aria-label="Search files" />
      </Command>
    </CommandDialog>
  );
}

describe("CommandDialog", () => {
  it("leaves nothing of itself on the page while closed", () => {
    render(dialog(false));

    expect(screen.queryByText("Attach from your files")).not.toBeInTheDocument();
    expect(screen.queryByText("Pick a file")).not.toBeInTheDocument();
  });

  it("is named and described by its title and description", () => {
    render(dialog(true));

    const opened = screen.getByRole("dialog", { name: "Attach from your files" });
    expect(opened).toHaveAccessibleDescription("Pick a file");
    expect(opened).toContainElement(
      screen.getByRole("heading", { name: "Attach from your files" }),
    );
  });
});
