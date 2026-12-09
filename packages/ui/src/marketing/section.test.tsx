import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Hero } from "./hero.js";
import { Section } from "./section.js";

describe("Section", () => {
  it("is a region named by its title, with no ground of its own by default", () => {
    render(<Section id="s" title="Plans" />);
    const region = screen.getByRole("region", { name: "Plans" });
    expect(region).toHaveAttribute("data-tone", "default");
    expect(region).not.toHaveClass("dark", "bg-muted", "bg-background");
  });

  it("as a band, runs its ground full width and keeps its content in the column it's given, inside the gutters", () => {
    render(
      <Section id="s" title="Open source" band width="reading" tone="inverse" className="brand-colourway">
        <p>Body</p>
      </Section>,
    );
    const region = screen.getByRole("region", { name: "Open source" });
    expect(region).toHaveClass("w-full", "dark", "bg-background", "brand-colourway");
    const column = region.querySelector('[data-slot="section-column"]');
    expect(column).toHaveClass("mx-auto", "max-w-3xl", "px-safe-4", "sm:px-safe-6");
    expect(column).toContainElement(screen.getByText("Body"));
  });

  it("as a band, defaults to the wide column", () => {
    render(<Section id="s" title="T" band />);
    expect(document.querySelector('[data-slot="section-column"]')).toHaveClass("max-w-5xl");
  });

  it("sets a muted ground, and the display face on the title when asked", () => {
    render(<Section id="s" title="Open source" tone="muted" display />);
    expect(screen.getByRole("region", { name: "Open source" })).toHaveClass("bg-muted");
    expect(screen.getByRole("heading", { name: "Open source" })).toHaveClass("font-display", "uppercase");
  });
});

describe("Hero", () => {
  it("sizes its headline up a step at lg", () => {
    const { rerender } = render(<Hero title="Websites for trades" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveClass("text-2xl", "sm:text-4xl");
    rerender(<Hero title="Websites for trades" size="lg" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveClass("text-3xl", "sm:text-5xl", "lg:text-6xl");
  });
});
