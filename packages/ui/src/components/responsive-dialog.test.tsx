import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "./button.js";
import { ResponsiveDialog } from "./responsive-dialog.js";

let width: number;
beforeEach(() => {
  width = window.innerWidth;
});
let height: number;
beforeEach(() => {
  height = window.innerHeight;
});
afterEach(() => {
  window.innerWidth = width;
  window.innerHeight = height;
  vi.unstubAllGlobals();
});

// A touch screen whose media queries answer from the window's size as it is now, as a browser's do.
function touchScreen(screenSize: { width: number; height: number }) {
  vi.stubGlobal("screen", screenSize);
  vi.stubGlobal("matchMedia", (query: string) => {
    const holds = (feature: string) => {
      const [name = "", value = ""] = feature.replace(/[()]/g, "").split(":").map((p) => p.trim());
      if (name === "max-width") return window.innerWidth <= Number.parseFloat(value);
      if (name === "max-height") return window.innerHeight <= Number.parseFloat(value);
      if (name === "min-width") return window.innerWidth >= Number.parseFloat(value);
      if (name === "pointer") return value === "coarse";
      return false;
    };
    return {
      matches: query.split(",").some((alt) => alt.split(" and ").every((f) => holds(f.trim()))),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as unknown as MediaQueryList;
  });
}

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

  // Android Chrome shrinks the window to what the keyboard leaves (interactive-widget=resizes-content): a tablet on its
  // side goes from 800 to 380 px tall as the keyboard opens, and must stay the dialog its reader is typing in.
  it("stays a dialog while a tablet's keyboard shrinks the window", async () => {
    touchScreen({ width: 800, height: 1280 });
    window.innerWidth = 1280;
    window.innerHeight = 800;
    const { rerender } = render(<Rename />);
    await userEvent.click(screen.getByRole("button", { name: "Rename" }));
    const field = screen.getByRole("textbox", { name: "Name" });
    await userEvent.type(field, "Q4");
    window.innerHeight = 380;
    window.dispatchEvent(new Event("resize"));
    rerender(<Rename />);
    const dialog = screen.getByRole("dialog", { name: "Rename project" });
    expect(dialog).not.toHaveAttribute("data-side");
    expect(screen.getByRole("textbox", { name: "Name" })).toBe(field);
    expect(field).toHaveFocus();
    expect(field).toHaveValue("Q4");
  });

  it("stays a sheet while a phone on its side has its keyboard up", async () => {
    touchScreen({ width: 390, height: 844 });
    window.innerWidth = 844;
    window.innerHeight = 390;
    const { rerender } = render(<Rename />);
    await userEvent.click(screen.getByRole("button", { name: "Rename" }));
    window.innerHeight = 150;
    rerender(<Rename />);
    expect(screen.getByRole("dialog", { name: "Rename project" })).toHaveAttribute("data-side", "bottom");
  });

  it("needs no description", () => {
    render(
      <ResponsiveDialog open title="Share">
        <p>Anyone with the link can read it.</p>
      </ResponsiveDialog>,
    );
    expect(screen.getByRole("dialog", { name: "Share" })).not.toHaveAttribute("aria-describedby");
  });
});
