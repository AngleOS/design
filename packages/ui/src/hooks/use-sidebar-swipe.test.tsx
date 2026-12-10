// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar, SidebarInset, SidebarProvider, SidebarTrigger } from "../components/sidebar.js";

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

// A phone's chat: a column whose message list scrolls on its own, with a code block that scrolls sideways, a field, and
// a carousel that swipes itself; outside the column, a bar of the app's own.
function renderChat({ swipe = "anywhere" as "edge" | "anywhere" } = {}) {
  render(
    <SidebarProvider>
      <Sidebar swipe={swipe}>
        <a href="/c/c1">A chat</a>
      </Sidebar>
      <SidebarInset>
        <SidebarTrigger />
        <div data-testid="list" data-sidebar-swipe-area className="overflow-y-auto">
          <p data-testid="message">The survey is booked for Thursday.</p>
          <pre data-testid="code" style={{ overflowX: "auto" }}>
            <code data-testid="line">npm run build -- --filter=@angleos/ui</code>
          </pre>
          <pre data-testid="short-code" style={{ overflowX: "auto" }}>
            <code>ls</code>
          </pre>
          <div data-testid="carousel" data-sidebar-swipe-area="false" />
          <div role="slider" aria-valuenow={1} data-testid="slider" />
          <div data-testid="editor" contentEditable suppressContentEditableWarning />
        </div>
        <textarea aria-label="Message" />
      </SidebarInset>
      <div data-testid="app-bar" />
    </SidebarProvider>,
  );
  // The code block is wider than its box; the short one fits.
  const code = screen.getByTestId("code");
  Object.defineProperty(code, "scrollWidth", { value: 900 });
  Object.defineProperty(code, "clientWidth", { value: 350 });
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

// pan puts a finger down on an element at (x, 300) and moves it by (dx, dy) in two steps, 50 ms apart after a rest of
// restMs, then lifts it. It returns the first move, whose default a sideways swipe prevents.
function pan(on: EventTarget, x: number, dx: number, dy = 0, restMs = 0) {
  touch("touchstart", x, 300, on);
  clock += restMs + 50;
  const first = touch("touchmove", x + dx / 2, 300 + dy / 2, on);
  clock += 50;
  touch("touchmove", x + dx, 300 + dy, on);
  touch("touchend", x + dx, 300 + dy, on);
  return first;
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

  describe('swipe="anywhere"', () => {
    afterEach(() => {
      document.getSelection()?.removeAllRanges();
    });

    it("opens the sidebar on a level pan to the right from the middle of the column, the sheet under the finger", () => {
      renderChat();

      touch("touchstart", 150, 300, screen.getByTestId("message"));
      clock += 50;
      const move = touch("touchmove", 200, 310, screen.getByTestId("message"));

      expect(move.defaultPrevented).toBe(true);
      expect(sheet()?.style.translate).toBe(`${50 - width}px`);
      clock += 50;
      touch("touchmove", 330, 320, screen.getByTestId("message"));
      touch("touchend", 330, 320, screen.getByTestId("message"));
      expect(sheet()).toBeInTheDocument();
    });

    it("opens from the column itself, from a list marked as a swipe area, and from a code block that fits", () => {
      renderChat();
      for (const on of [screen.getByRole("main"), screen.getByTestId("list"), screen.getByTestId("short-code")]) {
        pan(on, 150, 200);
        expect(sheet()).toBeInTheDocument();
        act(() => screen.getByRole("button", { name: /^close$/i }).click());
        expect(sheet()).not.toBeInTheDocument();
      }
    });

    it.each([
      ["a code block that scrolls sideways", "code"],
      ["a line inside that code block", "line"],
      ["an area marked data-sidebar-swipe-area=false (a carousel)", "carousel"],
      ["a slider", "slider"],
      ["a contenteditable editor", "editor"],
      ["an element outside the column", "app-bar"],
    ])("leaves a pan that starts on %s alone", (_, id) => {
      renderChat();

      const move = pan(screen.getByTestId(id), 150, 200);

      expect(move.defaultPrevented).toBe(false);
      expect(sheet()).not.toBeInTheDocument();
    });

    it("leaves a pan that starts in a text field alone", () => {
      renderChat();

      const move = pan(screen.getByRole("textbox", { name: "Message" }), 150, 200);

      expect(move.defaultPrevented).toBe(false);
      expect(sheet()).not.toBeInTheDocument();
    });

    it.each([
      ["a vertical scroll", 10, 200],
      ["a pan steeper than 30° (35°)", 200, 140],
      ["a pan to the left", -200, 0],
    ])("leaves %s to the page", (_, dx, dy) => {
      renderChat();

      const move = pan(screen.getByTestId("message"), 150, dx, dy);

      expect(move.defaultPrevented).toBe(false);
      expect(sheet()).not.toBeInTheDocument();
    });

    it("still opens on a 35° swipe from the edge, as without it", () => {
      renderChat();

      pan(document, 5, 200, 140);

      expect(sheet()).toBeInTheDocument();
    });

    it("leaves a pan after a long press alone: the finger was selecting text", () => {
      renderChat();

      const move = pan(screen.getByTestId("message"), 150, 200, 0, 600);

      expect(move.defaultPrevented).toBe(false);
      expect(sheet()).not.toBeInTheDocument();
    });

    it("leaves every pan alone while text is selected", () => {
      renderChat();
      document.getSelection()?.selectAllChildren(screen.getByTestId("message"));

      pan(screen.getByTestId("list"), 150, 200);

      expect(sheet()).not.toBeInTheDocument();
    });

    it("leaves a pan alone when text is selected as it starts moving", () => {
      renderChat();
      const message = screen.getByTestId("message");

      touch("touchstart", 150, 300, message);
      document.getSelection()?.selectAllChildren(message);
      clock += 50;
      const move = touch("touchmove", 250, 300, message);
      touch("touchend", 250, 300, message);

      expect(move.defaultPrevented).toBe(false);
      expect(sheet()).not.toBeInTheDocument();
    });

    it("marks the wrapper so styles.css gives the column pan-y, only on a phone and only with the option", () => {
      const wrapper = () => document.querySelector('[data-slot="sidebar-wrapper"]');
      renderChat();
      expect(wrapper()).toHaveAttribute("data-sidebar-swipe", "anywhere");
      cleanup();

      renderChat({ swipe: "edge" });
      expect(wrapper()).not.toHaveAttribute("data-sidebar-swipe");
      pan(screen.getByTestId("message"), 150, 200);
      expect(sheet()).not.toBeInTheDocument();
      cleanup();

      vi.stubGlobal("innerWidth", 1200);
      renderChat();
      expect(wrapper()).not.toHaveAttribute("data-sidebar-swipe");
    });

    it("gives sideways pans back to the browser while the page is pinch-zoomed", () => {
      const viewport = Object.assign(new EventTarget(), { scale: 2 });
      vi.stubGlobal("visualViewport", viewport);
      renderChat();
      const wrapper = document.querySelector('[data-slot="sidebar-wrapper"]');
      expect(wrapper).not.toHaveAttribute("data-sidebar-swipe");

      pan(screen.getByTestId("message"), 150, 200);
      expect(sheet()).not.toBeInTheDocument();

      act(() => {
        viewport.scale = 1;
        viewport.dispatchEvent(new Event("resize"));
      });
      expect(wrapper).toHaveAttribute("data-sidebar-swipe", "anywhere");
      pan(screen.getByTestId("message"), 150, 200);
      expect(sheet()).toBeInTheDocument();
    });
  });
});
