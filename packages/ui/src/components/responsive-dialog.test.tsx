import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Button } from "./button.js";
import { ResponsiveDialog } from "./responsive-dialog.js";

let width: number;
beforeEach(() => {
  width = window.innerWidth;
});
afterEach(() => {
  window.innerWidth = width;
});

function Rename() {
  return (
    <ResponsiveDialog
      trigger={<Button>Rename</Button>}
      title="Rename project"
      description="Its items keep their place."
      footer={<Button>Save</Button>}
      className="sm:max-w-md"
    >
      <input aria-label="Name" />
    </ResponsiveDialog>
  );
}

describe("ResponsiveDialog", () => {
  it("is a dialog on a wide screen", async () => {
    window.innerWidth = 1280;
    render(<Rename />);
    await userEvent.click(screen.getByRole("button", { name: "Rename" }));
    const dialog = screen.getByRole("dialog", { name: "Rename project" });
    expect(dialog).toHaveAccessibleDescription("Its items keep their place.");
    expect(dialog).toHaveClass("sm:max-w-md");
    expect(dialog).not.toHaveAttribute("data-side");
    expect(screen.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("is a sheet from the bottom on a phone", async () => {
    window.innerWidth = 375;
    render(<Rename />);
    await userEvent.click(screen.getByRole("button", { name: "Rename" }));
    const sheet = screen.getByRole("dialog", { name: "Rename project" });
    expect(sheet).toHaveAttribute("data-side", "bottom");
    expect(sheet).toHaveAccessibleDescription("Its items keep their place.");
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it.each([
    1280, 375,
  ])("gives the focus back to its trigger as it closes, %i px wide", async (px) => {
    window.innerWidth = px;
    render(<Rename />);
    const trigger = screen.getByRole("button", { name: "Rename" });
    await userEvent.click(trigger);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("needs no description", () => {
    render(
      <ResponsiveDialog open title="Share">
        <p>Anyone with the link can read it.</p>
      </ResponsiveDialog>,
    );
    expect(screen.getByRole("dialog", { name: "Share" })).not.toHaveAttribute("aria-describedby");
  });

  it("includes a drag handle, overscroll containment, and bottom breathing room on a phone without a footer", () => {
    window.innerWidth = 375;
    render(
      <ResponsiveDialog open title="Share">
        <p>Anyone with the link can read it.</p>
      </ResponsiveDialog>,
    );
    const sheet = screen.getByRole("dialog", { name: "Share" });
    expect(sheet).toHaveAttribute("data-side", "bottom");
    expect(sheet.querySelector("[data-sheet-handle]")).toBeInTheDocument();
    expect(sheet.className).toContain("overscroll-contain");
    expect(
      screen.getByText("Anyone with the link can read it.").parentElement?.className,
    ).toContain("pb-4");
  });
});
