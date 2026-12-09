import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ThemeScope } from "./theme-scope.js";

const themes = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark", className: "dark" },
  { value: "clay", label: "Clay", className: "clay" },
] as const;

function content(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[data-slot="theme-scope-content"]');
  if (!element) throw new Error("no scope");
  return element;
}

describe("ThemeScope", () => {
  it("starts on the first theme, its children inside it", () => {
    render(
      <ThemeScope label="Colours" themes={themes}>
        <button type="button">Book a visit</button>
      </ThemeScope>,
    );
    expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();
    expect(content()).toHaveAttribute("data-theme", "light");
    expect(content()).toContainElement(screen.getByRole("button", { name: "Book a visit" }));
  });

  it("applies the picked theme's class to its children alone", async () => {
    const { container } = render(
      <ThemeScope label="Colours" themes={themes} defaultValue="dark">
        <p>Sample</p>
      </ThemeScope>,
    );
    expect(content()).toHaveClass("dark");
    await userEvent.click(screen.getByRole("radio", { name: "Clay" }));
    expect(content()).toHaveClass("clay");
    expect(content()).not.toHaveClass("dark");
    expect(screen.getByRole("radiogroup", { name: "Colours" }).closest(".clay")).toBeNull();
    expect(container.querySelectorAll(".clay")).toHaveLength(1);
  });

  it("falls back to the first theme, in the control too, when the picked one leaves the list", () => {
    const { rerender } = render(
      <ThemeScope label="Colours" themes={themes} defaultValue="clay">
        <p>Sample</p>
      </ThemeScope>,
    );
    rerender(
      <ThemeScope label="Colours" themes={themes.slice(0, 2)} defaultValue="clay">
        <p>Sample</p>
      </ThemeScope>,
    );
    expect(content()).toHaveAttribute("data-theme", "light");
    expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();
  });
});
