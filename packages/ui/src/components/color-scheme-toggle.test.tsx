import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ColorSchemeToggle } from "./color-scheme-toggle.js";

describe("ColorSchemeToggle", () => {
  it("tags its moon and sun glyphs so :root.dark controls them even inside a local .dark header", () => {
    render(
      <div className="dark">
        <ColorSchemeToggle defaultScheme="light" />
      </div>,
    );
    const button = screen.getByRole("button", { name: "Switch to dark theme" });
    expect(button).toHaveAttribute("data-slot", "color-scheme-toggle");
    const moon = button.querySelector('[data-scheme-glyph="moon"]');
    const sun = button.querySelector('[data-scheme-glyph="sun"]');
    expect(moon).not.toBeNull();
    expect(sun).not.toBeNull();
    // Must not depend on Tailwind's ancestor-based `dark:opacity-*` variants.
    expect(moon).not.toHaveClass("dark:opacity-0");
    expect(sun).not.toHaveClass("dark:opacity-100");
  });
});
