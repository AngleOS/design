// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Page, PageColumn } from "./page.js";
import { PageSkeleton } from "./page-skeletons.js";

describe("Page", () => {
  it.each([
    ["slim", "max-w-sm"],
    ["narrow", "max-w-2xl"],
    ["reading", "max-w-3xl"],
    ["wide", "max-w-5xl"],
    ["full", "max-w-6xl"],
  ] as const)("takes the %s width", (width, maxWidth) => {
    render(<Page width={width}>Content</Page>);

    expect(screen.getByText("Content")).toHaveClass("mx-auto", "w-full", "gap-4", "sm:gap-6", maxWidth);
  });

  it("is narrow in an app's column, and leaves the main landmark and the gutters to the frame", () => {
    render(<Page>Content</Page>);

    const page = screen.getByText("Content");
    expect(page).toHaveClass("max-w-2xl");
    expect(page.tagName).toBe("DIV");
    expect(page.className).not.toContain("p-safe");
  });

  it("centres one thing on a screen of its own, the main landmark, clear of the safe area", () => {
    render(
      <Page layout="center" className="text-center">
        <h1>Sign in</h1>
      </Page>,
    );

    const main = screen.getByRole("main");
    expect(main).toHaveClass("min-h-dvh", "p-safe-4", "sm:p-safe-6");
    const content = screen.getByRole("heading").parentElement;
    expect(content).toHaveClass("m-auto", "max-w-2xl", "text-center");
    expect(main).not.toHaveClass("text-center");
  });

  it("lays a document out top to bottom at reading width, as the main landmark", () => {
    render(
      <Page layout="document" aria-label="Terms">
        <h1>Terms</h1>
      </Page>,
    );

    const main = screen.getByRole("main", { name: "Terms" });
    expect(main).toHaveClass("mx-auto", "max-w-3xl", "min-h-dvh", "flex-col", "gap-8", "p-safe-4", "sm:p-safe-6");
  });

  it("takes a width on its own screen too", () => {
    render(
      <Page layout="center" width="slim">
        <h1>Sign in</h1>
      </Page>,
    );

    expect(screen.getByRole("heading").parentElement).toHaveClass("max-w-sm");
  });
});

describe("PageColumn", () => {
  it("gives an app's pages their gutters, at least the safe area at the sides, and a container to measure", () => {
    render(<PageColumn>Content</PageColumn>);

    const column = screen.getByText("Content");
    expect(column).toHaveClass("@container/main", "p-4", "md:p-6");
    expect(column.className).toContain("pl-[max(1rem,var(--safe-left))]");
  });
});

describe("PageSkeleton", () => {
  it("paints at the width of the page it stands for, so nothing jumps when it arrives", () => {
    const { rerender } = render(<PageSkeleton />);
    const loading = () => screen.getByRole("status").parentElement;
    expect(loading()).toHaveClass("max-w-2xl");
    expect(loading()).toHaveAttribute("aria-busy", "true");

    rerender(<PageSkeleton width="wide" />);
    expect(loading()).toHaveClass("max-w-5xl");
  });

  it("draws a sub-page's way back before the page arrives", () => {
    render(<PageSkeleton back={{ href: "/agents", label: "Agents" }} />);

    expect(screen.getByRole("link", { name: /Back to\s?Agents/ })).toHaveAttribute("href", "/agents");
  });
});
