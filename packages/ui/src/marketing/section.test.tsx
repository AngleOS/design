import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Hero } from "./hero.js";
import { Section } from "./section.js";

describe("Section", () => {
  it("is a region named by its title, with no ground of its own by default", () => {
    render(<Section id="s" title="Plans" />);
    const region = screen.getByRole("region", { name: "Plans" });
    expect(region).not.toHaveAttribute("data-band");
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

  it("as a band, sets a muted ground, and the display face on the title when asked", () => {
    render(<Section id="s" title="Open source" band tone="muted" display />);
    expect(screen.getByRole("region", { name: "Open source" })).toHaveClass("bg-muted");
    expect(screen.getByRole("heading", { name: "Open source" })).toHaveClass("font-display", "uppercase");
  });

  // Without a band's padding a ground would run flush against the title and the content.
  it("sets no ground without band", () => {
    render(<Section id="s" title="Open source" tone="muted" />);
    expect(screen.getByRole("region", { name: "Open source" })).not.toHaveClass("bg-muted");
  });

  it("as a band without a title, renders no header and takes its name from the page's aria-labelledby", () => {
    render(
      <Section id="contact" band tone="inverse" aria-labelledby="contact-heading">
        <h2 id="contact-heading">Talk to us</h2>
      </Section>,
    );
    const region = screen.getByRole("region", { name: "Talk to us" });
    expect(region).toHaveAttribute("id", "contact");
    expect(region).toHaveAttribute("aria-labelledby", "contact-heading");
    expect(region.querySelector('[data-slot="section-header"]')).toBeNull();
    expect(screen.getAllByRole("heading")).toHaveLength(1);
  });

  it("as an untitled band with no label from the page, sets no aria-labelledby of its own", () => {
    render(<Section band aria-label="Contact" />);
    expect(screen.getByRole("region", { name: "Contact" })).not.toHaveAttribute("aria-labelledby");
  });

  it("puts a band's motif in an aria-hidden layer behind the content, low on a phone and full height from lg", () => {
    render(
      <Section id="s" title="Open source" band motif={<svg data-testid="art" />}>
        <p>Body</p>
      </Section>,
    );
    const region = screen.getByRole("region", { name: "Open source" });
    expect(region).toHaveClass("relative", "isolate", "overflow-hidden");
    const layer = region.querySelector('[data-slot="section-motif"]');
    expect(layer).toHaveAttribute("aria-hidden", "true");
    expect(layer).toContainElement(screen.getByTestId("art"));
    expect(layer).toHaveClass("pointer-events-none", "absolute", "-z-10", "inset-x-0", "bottom-0", "h-48");
    expect(layer).toHaveClass("lg:inset-y-0", "lg:h-auto");
    // First in the band, so the column (and its text) paints over it.
    expect(region.firstElementChild).toBe(layer);
    expect(layer).not.toContainElement(screen.getByText("Body"));
  });

  it("adds no motif layer, and no clipping, to a band without a motif", () => {
    render(<Section id="s" title="Open source" band />);
    const region = screen.getByRole("region", { name: "Open source" });
    expect(region.querySelector('[data-slot="section-motif"]')).toBeNull();
    expect(region).not.toHaveClass("isolate", "overflow-hidden");
  });

  it("keeps title required on a section that isn't a band (type-level)", () => {
    // @ts-expect-error A section that isn't a band needs a title.
    const untitled = <Section id="s" />;
    // @ts-expect-error The lead copy goes with a title.
    const leadOnly = <Section band description="Lead" />;
    expect([untitled, leadOnly]).toHaveLength(2);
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
