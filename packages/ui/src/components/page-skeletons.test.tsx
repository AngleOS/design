// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ListSkeleton, PageSkeleton } from "./page-skeletons.js";

const placeholders = (root: HTMLElement) => root.querySelectorAll('[data-slot="skeleton"]').length;

describe("ListSkeleton", () => {
  it.each([
    ["rows", 2],
    ["cards", 2],
  ] as const)("says it's loading, with a %s placeholder per row", (variant, perRow) => {
    const { container } = render(<ListSkeleton rows={4} variant={variant} />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    expect(placeholders(container)).toBe(4 * perRow);
  });
});

describe("PageSkeleton", () => {
  it("stands for a list page at its width, announcing the load once", () => {
    const { container } = render(<PageSkeleton width="reading" list="cards" />);

    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(container.firstChild).toHaveClass("max-w-3xl");
    expect(container.querySelectorAll(".rounded-xl.border")).toHaveLength(6);
  });
});
