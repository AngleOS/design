// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Sidebar,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "./sidebar.js";
import { SIDEBAR_WIDTH_STORAGE_KEY } from "../lib/sidebar.js";
import { TooltipProvider } from "./tooltip.js";

const REM = 16;
const windowWidth = 1600;
const storageKey = SIDEBAR_WIDTH_STORAGE_KEY;

function State() {
  return <output data-testid="state">{useSidebar().state}</output>;
}

function renderRail(side: "left" | "right" = "left") {
  render(
    <TooltipProvider>
      <SidebarProvider>
        <Sidebar side={side}>
          <SidebarRail />
        </Sidebar>
        <State />
      </SidebarProvider>
    </TooltipProvider>,
  );
  return screen.getByRole("separator", { name: "Resize sidebar" });
}

function state() {
  return screen.getByTestId("state").textContent;
}

function shownWidth() {
  return document.documentElement.style.getPropertyValue("--sidebar-width");
}

function shownRem() {
  return Number(screen.getByRole("separator").getAttribute("aria-valuenow"));
}

function drag(rail: HTMLElement, fromX: number, ...toXs: number[]) {
  fireEvent.pointerDown(rail, { pointerId: 1, button: 0, clientX: fromX });
  for (const clientX of toXs) fireEvent.pointerMove(rail, { pointerId: 1, buttons: 1, clientX });
  fireEvent.pointerUp(rail, { pointerId: 1, clientX: toXs.at(-1) ?? fromX });
  fireEvent.click(rail, { detail: 1 });
}

function click(rail: HTMLElement) {
  drag(rail, 100);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("innerWidth", windowWidth);
  Element.prototype.setPointerCapture = () => {};
  document.documentElement.style.fontSize = `${REM}px`;
  localStorage.removeItem(storageKey);
});

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.removeAttribute("style");
});

describe("SidebarRail", () => {
  it("is a focusable vertical separator with its value", () => {
    const rail = renderRail();

    expect(rail.tabIndex).toBe(0);
    expect(rail).toHaveAttribute("aria-orientation", "vertical");
    expect(rail).toHaveAttribute("aria-valuemin", "12");
    expect(rail).toHaveAttribute("aria-valuemax", "28");
    expect(rail).toHaveAttribute("aria-valuenow", "16");
  });

  it("drags to a width, shows it live and stores it", () => {
    const rail = renderRail();

    fireEvent.pointerDown(rail, { pointerId: 1, button: 0, clientX: 256 });
    fireEvent.pointerMove(rail, { pointerId: 1, buttons: 1, clientX: 256 + 4 * REM });

    expect(shownRem()).toBe(20);
    expect(shownWidth()).toContain("20rem");
    expect(document.documentElement).toHaveAttribute("data-sidebar-resizing");
    expect(localStorage.getItem(storageKey)).toBeNull();

    fireEvent.pointerUp(rail, { pointerId: 1, clientX: 256 + 4 * REM });

    expect(document.documentElement).not.toHaveAttribute("data-sidebar-resizing");
    expect(localStorage.getItem(storageKey)).toBe("20");
  });

  // The maximum: the keys' limit below, and clampSidebarWidth.
  it("stops a drag at the minimum", () => {
    const rail = renderRail();

    drag(rail, 256, 0);

    expect(shownRem()).toBe(12);
  });

  it("stops at 40% of a narrow window", () => {
    vi.stubGlobal("innerWidth", 800);
    const rail = renderRail();

    drag(rail, 256, 5000);

    expect(shownRem()).toBe(20);
    expect(rail).toHaveAttribute("aria-valuemax", "20");
  });

  it("drags the other way on a sidebar on the right", () => {
    const rail = renderRail("right");

    drag(rail, 1000, 1000 - 2 * REM);

    expect(shownRem()).toBe(18);
  });

  it("doesn't collapse on a click, which leaves the width as it was", () => {
    const rail = renderRail();
    drag(rail, 256, 256 + 2 * REM);

    click(rail);
    drag(rail, 256, 258);
    act(() => vi.runAllTimers());

    expect(state()).toBe("expanded");
    expect(shownRem()).toBe(18);
    expect(localStorage.getItem(storageKey)).toBe("18");
  });

  it("leaves while the sidebar is collapsed and comes back with the dragged width", () => {
    const rail = renderRail();
    drag(rail, 256, 256 + 2 * REM);

    fireEvent.keyDown(window, { key: "b", metaKey: true });
    expect(state()).toBe("collapsed");
    expect(screen.queryByRole("separator")).toBeNull();

    fireEvent.keyDown(window, { key: "b", metaKey: true });
    expect(shownRem()).toBe(18);
  });

  it("keeps the width after a press that slides along the edge", () => {
    const rail = renderRail();

    fireEvent.pointerDown(rail, { pointerId: 1, button: 0, clientX: 256, clientY: 100 });
    fireEvent.pointerMove(rail, { pointerId: 1, buttons: 1, clientX: 256, clientY: 300 });
    fireEvent.pointerUp(rail, { pointerId: 1, clientX: 256, clientY: 300 });
    fireEvent.click(rail, { detail: 1 });
    act(() => vi.runAllTimers());

    expect(state()).toBe("expanded");
    expect(shownRem()).toBe(16);
  });

  it("ends a drag whose button was released unseen, keeping the width it reached", () => {
    const rail = renderRail();
    fireEvent.pointerDown(rail, { pointerId: 1, button: 0, clientX: 256 });
    fireEvent.pointerMove(rail, { pointerId: 1, buttons: 1, clientX: 256 + 2 * REM });

    fireEvent.pointerMove(rail, { pointerId: 1, buttons: 0, clientX: 256 + 8 * REM });

    expect(shownRem()).toBe(18);
    expect(document.documentElement).not.toHaveAttribute("data-sidebar-resizing");
    expect(localStorage.getItem(storageKey)).toBe("18");
  });

  it("resets to the default on a double-click without collapsing", () => {
    const rail = renderRail();
    drag(rail, 256, 256 + 4 * REM);

    click(rail);
    fireEvent.pointerDown(rail, { pointerId: 1, button: 0, clientX: 100 });
    fireEvent.pointerUp(rail, { pointerId: 1, clientX: 100 });
    fireEvent.click(rail, { detail: 2 });
    fireEvent.doubleClick(rail, { detail: 2 });
    act(() => vi.runAllTimers());

    expect(state()).toBe("expanded");
    expect(shownRem()).toBe(16);
    expect(localStorage.getItem(storageKey)).toBe("16");
  });

  it.each([
    { side: "left", key: "ArrowRight", want: 17 },
    { side: "left", key: "ArrowLeft", want: 15 },
    { side: "right", key: "ArrowRight", want: 15 },
    { side: "right", key: "ArrowLeft", want: 17 },
  ] as const)("on the $side, $key sets $want rem", ({ side, key, want }) => {
    const rail = renderRail(side);

    fireEvent.keyDown(rail, { key });

    expect(rail).toHaveAttribute("aria-valuenow", String(want));
    expect(localStorage.getItem(storageKey)).toBe(String(want));
  });

  it("starts from the stored width and stops the keys at the limit", () => {
    localStorage.setItem(storageKey, "27.5");
    const rail = renderRail();
    expect(rail).toHaveAttribute("aria-valuenow", "27.5");

    fireEvent.keyDown(rail, { key: "ArrowRight" });
    fireEvent.keyDown(rail, { key: "ArrowRight" });

    expect(rail).toHaveAttribute("aria-valuenow", "28");
  });

  it("isn't in a phone's sidebar sheet", () => {
    vi.stubGlobal("innerWidth", 390);
    render(
      <TooltipProvider>
        <SidebarProvider>
          <Sidebar>
            <SidebarRail />
          </Sidebar>
          <SidebarTrigger />
        </SidebarProvider>
      </TooltipProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open sidebar" }));

    expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    expect(screen.queryByRole("separator", { name: "Resize sidebar" })).toBeNull();
  });
});
