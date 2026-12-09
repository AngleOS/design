// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ColorSchemeToggle } from "./color-scheme-toggle.js";
import { IconAction } from "./icon-action.js";

describe("IconAction", () => {
  it("is type=button, so a click inside a form doesn't submit it", async () => {
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    render(
      <form onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)}>
        <IconAction label="Edit">✎</IconAction>
        <ColorSchemeToggle />
      </form>,
    );

    for (const name of ["Edit", "Switch to dark theme"]) {
      const button = screen.getByRole("button", { name });
      expect(button.getAttribute("type")).toBe("button");
      await userEvent.click(button);
    }
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("takes the type it's given, and leaves an asChild link untyped", () => {
    render(
      <>
        <IconAction label="Save" type="submit">✓</IconAction>
        <IconAction label="Open" asChild>
          <a href="/a/1">↗</a>
        </IconAction>
      </>,
    );

    expect(screen.getByRole("button", { name: "Save" }).getAttribute("type")).toBe("submit");
    expect(screen.getByRole("link", { name: "Open" }).hasAttribute("type")).toBe(false);
  });
});
