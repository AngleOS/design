// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Sidebar,
  SidebarCollapseButton,
  SidebarProvider,
  SidebarRail,
  useSidebar,
} from "./sidebar.js";

function State() {
  return <output data-testid="state">{useSidebar().state}</output>;
}

function renderSidebar({ defaultOpen = true } = {}) {
  render(
    <SidebarProvider defaultOpen={defaultOpen}>
      <Sidebar>
        <SidebarCollapseButton />
        <a href="/c/1">A chat</a>
        <SidebarRail />
      </Sidebar>
      <State />
      <button type="button">In the page</button>
    </SidebarProvider>,
  );
}

const state = () => screen.getByTestId("state").textContent;
const sidebar = () => document.querySelector('[data-slot="sidebar"]') as HTMLElement;
const container = () => document.querySelector('[data-slot="sidebar-container"]') as HTMLElement;
const hotZone = () => document.querySelector('[data-slot="sidebar-hot-zone"]') as HTMLElement;
const peeking = () => sidebar().dataset.peeking === "true";

function pointerTo(element: Element, clientX: number) {
  fireEvent.pointerEnter(element, { pointerType: "mouse", clientX });
}

function pointerOff(element: Element, clientX: number) {
  fireEvent.pointerLeave(element, { pointerType: "mouse", clientX });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal("innerWidth", 1440);
  document.cookie = "sidebar_state=; max-age=0; path=/";
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// jsdom 31 matches :focus-visible on every focused element; a browser doesn't on the focus a mouse click gives.
function focusFromAMouse() {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector) {
    return selector === ":focus-visible" ? false : matches.call(this, selector);
  });
}

describe("the sidebar's collapse button", () => {
  it("collapses and expands the sidebar, saying which it does, and keeps the state in the cookie", async () => {
    renderSidebar();
    const button = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(button).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(button);

    expect(state()).toBe("collapsed");
    expect(button).toHaveAccessibleName("Expand sidebar");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(document.cookie).toContain("sidebar_state=false");

    await userEvent.click(button);

    expect(state()).toBe("expanded");
    expect(document.cookie).toContain("sidebar_state=true");
  });

  it("is kept by ⌘B and Ctrl+B", () => {
    renderSidebar();

    fireEvent.keyDown(window, { key: "b", metaKey: true });
    expect(state()).toBe("collapsed");

    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(state()).toBe("expanded");
  });

  it("starts collapsed from the saved state", () => {
    renderSidebar({ defaultOpen: false });

    expect(state()).toBe("collapsed");
    expect(hotZone()).toBeInTheDocument();
  });
});

describe("the collapsed sidebar", () => {
  it("has no hot zone while open", () => {
    renderSidebar();

    expect(hotZone()).toBeNull();
  });

  it("peeks over the page as soon as the pointer reaches the window's edge", () => {
    renderSidebar({ defaultOpen: false });
    expect(peeking()).toBe(false);

    pointerTo(hotZone(), 2);

    expect(peeking()).toBe(true);
    expect(state()).toBe("collapsed");
  });

  it("hides half a second after the pointer leaves near the edge, unless it comes back", () => {
    renderSidebar({ defaultOpen: false });
    pointerTo(hotZone(), 2);
    pointerTo(container(), 10);
    pointerOff(container(), 60);

    act(() => vi.advanceTimersByTime(499));
    expect(peeking()).toBe(true);
    pointerTo(container(), 60);
    act(() => vi.advanceTimersByTime(1000));
    expect(peeking()).toBe(true);

    pointerOff(container(), 60);
    act(() => vi.advanceTimersByTime(500));
    expect(peeking()).toBe(false);
  });

  it("hides at once when the pointer leaves far from the edge", () => {
    renderSidebar({ defaultOpen: false });
    pointerTo(hotZone(), 2);

    pointerOff(container(), 300);
    act(() => vi.advanceTimersByTime(0));

    expect(peeking()).toBe(false);
  });

  // A pointer that crosses the edge and moves on within the slide's quarter second left it open (angle-ai#5933).
  it("hides when the pointer leaves while it is still sliding out", () => {
    renderSidebar({ defaultOpen: false });
    pointerTo(hotZone(), 2);
    container().getAnimations = () => [{} as Animation];

    pointerOff(hotZone(), 720);
    act(() => vi.advanceTimersByTime(0));

    expect(peeking()).toBe(false);
  });

  it("stays out for a pointer that moves into it while it is still sliding out", () => {
    renderSidebar({ defaultOpen: false });
    pointerTo(hotZone(), 2);
    container().getAnimations = () => [{} as Animation];

    pointerOff(hotZone(), 16);
    pointerTo(container(), 20);
    act(() => vi.advanceTimersByTime(1000));

    expect(peeking()).toBe(true);
  });

  it("doesn't peek for a touch", () => {
    renderSidebar({ defaultOpen: false });

    fireEvent.pointerEnter(hotZone(), { pointerType: "touch", clientX: 2 });

    expect(peeking()).toBe(false);
  });

  it("isn't pinned open by a click on a link in it", async () => {
    focusFromAMouse();
    renderSidebar({ defaultOpen: false });
    pointerTo(hotZone(), 2);
    const link = screen.getByRole("link", { name: "A chat" });
    link.addEventListener("click", (event) => event.preventDefault());

    await userEvent.click(link);
    expect(state()).toBe("collapsed");

    pointerOff(container(), 400);
    act(() => vi.advanceTimersByTime(0));
    expect(peeking()).toBe(false);
  });

  it("shows while the keyboard is in it, and hides when focus leaves", async () => {
    renderSidebar({ defaultOpen: false });

    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveFocus();
    expect(peeking()).toBe(true);

    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "In the page" })).toHaveFocus();
    expect(peeking()).toBe(false);
  });

  it("is pinned open by its expand button, which then collapses it", async () => {
    renderSidebar({ defaultOpen: false });
    pointerTo(hotZone(), 2);

    await userEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));

    expect(state()).toBe("expanded");
    expect(peeking()).toBe(false);
    expect(screen.getByRole("separator", { name: "Resize sidebar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveFocus();
  });
});
