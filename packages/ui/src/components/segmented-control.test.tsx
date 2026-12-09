import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "./segmented-control.js";

const segments = [
  { value: "all", label: "All" },
  { value: "running", label: "Running" },
  { value: "failed", label: "Failed", disabled: true },
] as const;

function Filter() {
  const [value, setValue] = useState<(typeof segments)[number]["value"]>("all");
  return <SegmentedControl label="Show" value={value} onValueChange={setValue} segments={segments} />;
}

function rect(x: number, width: number): DOMRect {
  return {
    x,
    y: 0,
    left: x,
    top: 0,
    right: x + width,
    bottom: 40,
    width,
    height: 40,
    toJSON: () => ({}),
  };
}

describe("SegmentedControl", () => {
  it("is a named choice with the current segment picked", () => {
    render(<Filter />);
    expect(screen.getByRole("radiogroup", { name: "Show" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "All" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Running" })).not.toBeChecked();
  });

  it("picks the segment tapped", async () => {
    render(<Filter />);
    await userEvent.click(screen.getByRole("radio", { name: "Running" }));
    expect(screen.getByRole("radio", { name: "Running" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "All" })).not.toBeChecked();
  });

  it("keeps a segment picked when it is tapped again", async () => {
    render(<Filter />);
    await userEvent.click(screen.getByRole("radio", { name: "All" }));
    expect(screen.getByRole("radio", { name: "All" })).toBeChecked();
  });

  it("scrolls a picked segment that is out of view into it", () => {
    const spy = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        return this.getAttribute("role") === "radiogroup" ? rect(0, 300) : rect(290, 100);
      });
    render(<Filter />);
    expect(screen.getByRole("radiogroup", { name: "Show" }).scrollLeft).toBe(90);
    spy.mockRestore();
  });

  it("can't pick a disabled segment", () => {
    render(<Filter />);
    expect(screen.getByRole("radio", { name: "Failed" })).toBeDisabled();
  });

  it("shows subtle edge fades while the track overflows horizontally", () => {
    const { container } = render(<Filter />);
    const group = screen.getByRole("radiogroup", { name: "Show" });
    Object.defineProperties(group, {
      clientWidth: { value: 200, configurable: true },
      scrollWidth: { value: 420, configurable: true },
      scrollLeft: { value: 0, writable: true, configurable: true },
    });

    fireEvent.scroll(group);
    expect(container.querySelector('[data-fade="left"]')).toBeNull();
    expect(container.querySelector('[data-fade="right"]')).not.toBeNull();

    group.scrollLeft = 80;
    fireEvent.scroll(group);
    expect(container.querySelector('[data-fade="left"]')).not.toBeNull();
    expect(container.querySelector('[data-fade="right"]')).not.toBeNull();

    group.scrollLeft = 220;
    fireEvent.scroll(group);
    expect(container.querySelector('[data-fade="left"]')).not.toBeNull();
    expect(container.querySelector('[data-fade="right"]')).toBeNull();
  });
});

describe("SegmentedControl's server markup", () => {
  // A page with a strict Content-Security-Policy (no 'unsafe-inline' styles) blocks style attributes in its HTML.
  it("carries no style attribute", () => {
    const html = renderToStaticMarkup(
      <SegmentedControl label="Show" value="all" onValueChange={() => {}} segments={segments} />,
    );
    expect(html).toContain('role="radiogroup"');
    expect(html).not.toMatch(/\sstyle=/);
  });
});
