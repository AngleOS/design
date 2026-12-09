import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Cta } from "./cta.js";
import { FeatureGrid } from "./feature-grid.js";
import { Hero } from "./hero.js";
import { Section } from "./section.js";

// The deprecated props are still accepted (removed in the next major) but render nothing, and warn once in development.
afterEach(() => vi.restoreAllMocks());

test.each([
  ["Hero", () => <Hero eyebrow="Beta" title="Title" />],
  ["Section", () => <Section id="s" eyebrow="Beta" title="Title" />],
  ["Cta", () => <Cta eyebrow="Beta" title="Title" actions={null} />],
  ["FeatureGrid", () => <FeatureGrid items={[{ eyebrow: "Beta", title: "Title", description: "Text" }]} />],
])("%s no longer renders an eyebrow, and warns", (name, Block) => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { container } = render(<Block />);
  expect(screen.queryByText("Beta")).toBeNull();
  expect(container.querySelector('[data-slot="eyebrow"]')).toBeNull();
  expect(warn).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^@angleos/ui: ${name}'s .*\`eyebrow\` is deprecated`)));
});

test('FeatureGrid renders variant="cards" plain, with its icon beside the title', () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { container } = render(
    <FeatureGrid variant="cards" items={[{ icon: <svg data-testid="icon" />, title: "Two regions", description: "Text" }]} />,
  );
  expect(container.querySelector("[data-variant]")).toBeNull();
  expect(container.querySelector('[data-slot="feature-item"]')).not.toHaveClass("rounded-xl", "border");
  expect(screen.getByRole("heading", { name: "Two regions" })).toContainElement(screen.getByTestId("icon"));
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('`variant="cards"` is deprecated'));
});

test("a block without deprecated props doesn't warn", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  render(<Hero title="Title" />);
  render(<FeatureGrid items={[{ title: "Title", description: "Text" }]} />);
  expect(warn).not.toHaveBeenCalled();
});
