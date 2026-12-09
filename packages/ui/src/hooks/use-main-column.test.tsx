import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageColumn } from "../components/page.js";
import { MAIN_COLUMN_ID } from "../lib/main-column.js";
import { useMainColumnAtLeast } from "./use-main-column.js";

let observed: { target: Element; resize: (width: number) => void }[] = [];

class FakeResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe(target: Element) {
    observed.push({
      target,
      resize: (width) =>
        this.callback(
          [{ target, contentRect: { width } } as unknown as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        ),
    });
  }
  disconnect() {
    observed = observed.filter(({ target }) => !target.isConnected);
  }
}

function Wide() {
  return <output>{useMainColumnAtLeast(64) ? "beside" : "under"}</output>;
}

beforeEach(() => {
  observed = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useMainColumnAtLeast", () => {
  it("assumes the column is wide until it's measured, as the server does", () => {
    render(
      <div id={MAIN_COLUMN_ID}>
        <Wide />
      </div>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("beside");
  });

  it("follows the page column's content width, in the root's rem", () => {
    render(
      <div id={MAIN_COLUMN_ID}>
        <Wide />
      </div>,
    );
    const column = observed.find(({ target }) => target.id === MAIN_COLUMN_ID);
    if (!column) throw new Error("the page column isn't observed");

    act(() => column.resize(1023));
    expect(screen.getByRole("status")).toHaveTextContent("under");
    act(() => column.resize(1024));
    expect(screen.getByRole("status")).toHaveTextContent("beside");
  });

  it("follows the app's text size, which scales the rem without resizing the column", async () => {
    render(
      <div id={MAIN_COLUMN_ID}>
        <Wide />
      </div>,
    );
    const column = observed.find(({ target }) => target.id === MAIN_COLUMN_ID);
    if (!column) throw new Error("the page column isn't observed");
    act(() => column.resize(1100));
    expect(screen.getByRole("status")).toHaveTextContent("beside");

    vi.spyOn(window, "getComputedStyle").mockReturnValue({ fontSize: "18px" } as CSSStyleDeclaration);
    await act(async () => {
      document.documentElement.dataset.textSize = "large";
    });
    expect(screen.getByRole("status")).toHaveTextContent("under");
    delete document.documentElement.dataset.textSize;
  });

  it("measures a PageColumn", () => {
    render(
      <PageColumn>
        <Wide />
      </PageColumn>,
    );
    const column = observed.find(({ target }) => target.id === MAIN_COLUMN_ID);
    if (!column) throw new Error("the page column isn't observed");
    expect(column.target).toHaveAttribute("data-slot", "page-column");

    act(() => column.resize(800));
    expect(screen.getByRole("status")).toHaveTextContent("under");
  });

  it("measures a PageColumn", () => {
    render(
      <PageColumn>
        <Wide />
      </PageColumn>,
    );
    const column = observed.find(({ target }) => target.id === MAIN_COLUMN_ID);
    if (!column) throw new Error("the page column isn't observed");
    expect(column.target).toHaveAttribute("data-slot", "page-column");

    act(() => column.resize(800));
    expect(screen.getByRole("status")).toHaveTextContent("under");
  });

  it("takes the viewport for the column outside the app's layout", () => {
    render(<Wide />);
    const root = observed.find(({ target }) => target === document.documentElement);
    if (!root) throw new Error("the root isn't observed");

    act(() => root.resize(800));
    expect(screen.getByRole("status")).toHaveTextContent("under");
  });
});
