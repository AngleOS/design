// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar, SidebarProvider, SidebarTrigger } from "../components/sidebar.js";

const width = 288;

beforeEach(() => {
  vi.stubGlobal("innerWidth", 390);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(width);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderSidebar() {
  render(
    <SidebarProvider>
      <SidebarTrigger />
      <Sidebar>
        <a href="/c/c1">A chat</a>
      </Sidebar>
    </SidebarProvider>,
  );
}

let clock = 0;

// touch lands on the sheet while it is open, as a finger on it would, and on the page otherwise.
function touch(type: string, x: number, y = 300, on: EventTarget = sheet() ?? document) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const point = { clientX: x, clientY: y };
  Object.assign(event, { touches: type === "touchend" ? [] : [point], changedTouches: [point] });
  Object.defineProperty(event, "timeStamp", { value: clock });
  act(() => {
    on.dispatchEvent(event);
  });
  return event;
}

// swipe moves a finger from first through the rest, 100 ms per step.
function swipe(first: number, ...rest: number[]) {
  const on = sheet() ?? document;
  touch("touchstart", first, 300, on);
  for (const x of rest) {
    clock += 100;
    touch("touchmove", x, 300, on);
  }
  touch("touchend", rest.at(-1) ?? first, 300, on);
}

function sheet() {
  return screen.queryByRole("dialog");
}

describe("useSidebarSwipe", () => {
  it("opens the sidebar on a swipe from the left edge, the sheet under the finger", () => {
    renderSidebar();

    touch("touchstart", 5);
    clock += 100;
    const move = touch("touchmove", 105);

    expect(move.defaultPrevented).toBe(true);
    expect(sheet()?.style.translate).toBe(`${100 - width}px`);
    clock += 100;
    touch("touchmove", 205);
    touch("touchend", 205);
    expect(sheet()).toBeInTheDocument();
    expect(sheet()?.style.translate).toBe("");
  });

  it.each([
    ["a swipe that starts away from the edge", 60, [260]],
    ["a slow, short swipe", 5, [25, 45, 65]],
  ])("leaves the sidebar shut on %s", (_, first, rest) => {
    renderSidebar();

    swipe(first, ...rest);

    expect(sheet()).not.toBeInTheDocument();
  });

  it("leaves a vertical scroll from the edge to the page", () => {
    renderSidebar();

    touch("touchstart", 5, 300);
    const move = touch("touchmove", 8, 400);
    touch("touchend", 8, 400);

    expect(move.defaultPrevented).toBe(false);
    expect(sheet()).not.toBeInTheDocument();
  });

  it("opens on a quick flick from the edge however short", () => {
    renderSidebar();

    touch("touchstart", 5);
    clock += 10;
    touch("touchmove", 25);
    clock += 10;
    touch("touchmove", 45);
    touch("touchend", 45);

    expect(sheet()).toBeInTheDocument();
  });

  it("closes the sidebar on a swipe to the left, and stays open on a short slow one", () => {
    renderSidebar();
    act(() => screen.getByRole("button", { name: /^(open|close) sidebar$/i }).click());

    swipe(200, 180, 160, 140);
    expect(sheet()).toBeInTheDocument();
    expect(sheet()?.style.translate).toBe("");

    swipe(250, 150, 50);
    expect(sheet()).not.toBeInTheDocument();
  });

  it("leaves a sideways drag in a dialog opened from the sidebar to that dialog", () => {
    renderSidebar();
    act(() => screen.getByRole("button", { name: /^(open|close) sidebar$/i }).click());
    const dialog = document.body.appendChild(document.createElement("div"));

    touch("touchstart", 250, 300, dialog);
    clock += 100;
    touch("touchmove", 50, 300, dialog);
    touch("touchend", 50, 300, dialog);

    expect(sheet()).toBeInTheDocument();
    dialog.remove();
  });

  it("closes on a swipe on the sidebar's overlay, not on the overlay of a sheet opened over it", () => {
    renderSidebar();
    act(() => screen.getByRole("button", { name: /^(open|close) sidebar$/i }).click());
    const ownOverlay = sheet()?.previousElementSibling;
    if (!ownOverlay) throw new Error("the sidebar has no overlay");
    expect(ownOverlay).toHaveAttribute("data-slot", "sheet-overlay");
    const otherOverlay = document.body.appendChild(document.createElement("div"));
    otherOverlay.dataset.slot = "sheet-overlay";

    touch("touchstart", 380, 300, otherOverlay);
    clock += 50;
    touch("touchmove", 200, 300, otherOverlay);
    touch("touchend", 200, 300, otherOverlay);
    expect(sheet()).toBeInTheDocument();

    touch("touchstart", 380, 300, ownOverlay);
    clock += 50;
    touch("touchmove", 200, 300, ownOverlay);
    touch("touchend", 200, 300, ownOverlay);
    expect(sheet()).not.toBeInTheDocument();
    otherOverlay.remove();
  });

  // Safari's back swipe and Android's back gesture take an edge swipe from the page however it listens (WebKit
  // r255456), which then gets touchcancel, or pagehide as it leaves.
  it.each(["touchcancel", "pagehide"])(
    "shuts the sheet when the browser takes an opening swipe (%s)",
    (type) => {
      renderSidebar();

      touch("touchstart", 5);
      clock += 10;
      touch("touchmove", 205);
      expect(sheet()).toBeInTheDocument();
      act(() => {
        if (type === "pagehide") window.dispatchEvent(new Event("pagehide"));
        else touch("touchcancel", 205);
      });

      expect(sheet()).not.toBeInTheDocument();
    },
  );

  it("leaves the sidebar open when the browser takes a closing swipe", () => {
    renderSidebar();
    act(() => screen.getByRole("button", { name: /^(open|close) sidebar$/i }).click());

    touch("touchstart", 250);
    clock += 10;
    touch("touchmove", 50);
    touch("touchcancel", 50);

    expect(sheet()).toBeInTheDocument();
    expect(sheet()?.style.translate).toBe("");
  });

  it("holds no scroll for the main thread while no swipe can start", () => {
    const listen = vi.spyOn(document, "addEventListener");
    renderSidebar();

    swipe(200, 220);

    expect(listen.mock.calls.filter(([type]) => type === "touchmove")).toEqual([]);
  });
});
