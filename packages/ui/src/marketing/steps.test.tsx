import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Steps } from "./steps.js";

const items = [
  { title: "Send us the form", description: "Name, trade and phone number." },
  { title: "We call within a day" },
  { title: "Your site is live", description: "On your own domain." },
];

describe("Steps", () => {
  it("is an ordered list of the steps, in order", () => {
    const { container } = render(<Steps items={items} />);
    const list = screen.getByRole("list");
    expect(list.tagName).toBe("OL");
    const steps = within(list).getAllByRole("listitem");
    expect(steps.map((s) => s.querySelector('[data-slot="step-title"]')?.textContent)).toEqual(
      items.map((i) => i.title),
    );
    expect(container.querySelectorAll('[data-slot="step-description"]')).toHaveLength(2);
  });

  it("numbers each step from 1, hidden from a screen reader, which hears the list's own", () => {
    const { container } = render(<Steps items={items} />);
    const markers = [...container.querySelectorAll('[data-slot="step-marker"]')];
    expect(markers.map((m) => m.textContent)).toEqual(["1", "2", "3"]);
    for (const m of markers) expect(m).toHaveAttribute("aria-hidden", "true");
  });

  it("joins each step to the next, and not the last to nothing", () => {
    const { container } = render(<Steps items={items} />);
    const steps = container.querySelectorAll('[data-slot="step"]');
    expect([...steps].map((s) => s.querySelector('[data-slot="step-line"]') !== null)).toEqual([true, true, false]);
  });
});
