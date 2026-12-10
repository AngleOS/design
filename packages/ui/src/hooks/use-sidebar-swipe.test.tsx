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

const iPhone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1";
const iPad =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15";
const android =
  "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";

// on is a phone: its user agent, its touch points (jsdom has none) and the entries in its tab.
function on(agent: string, entries: number) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(agent);
  Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 5 });
  vi.spyOn(History.prototype, "length", "get").mockReturnValue(entries);
}

// opensFrom is whether a swipe from x opens the sidebar.
function opensFrom(x: number) {
  renderSidebar();
  swipe(x, x + 100, x + 200);
  const opened = sheet() !== null;
  cleanup();
  return opened;
}

// iOS takes a touch in a strip at the left edge for its back swipe whenever the tab has a page to go back to, and the
// page only learns it lost the touch after the touch has moved (design#182).
describe("useSidebarSwipe where iOS's back swipe takes the edge", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "maxTouchPoints");
  });

  it.each([
    ["an iPhone, a page behind", iPhone, 2, [false, true, true, false]],
    ["an iPad, a page behind", iPad, 3, [false, true, true, false]],
    ["an iPhone, a page opened fresh", iPhone, 1, [true, true, false, false]],
    ["Android, a page behind", android, 2, [true, true, false, false]],
  ] as const)("opens from the zone for %s", (_, agent, entries, expected) => {
    on(agent, entries);

    expect([5, 24, 40, 60].map(opensFrom)).toEqual(expected);
  });

  // The Home Screen app has a back swipe of its own (since iOS 12.2), so it is no different from Safari.
  it("opens from the edge in a Home Screen app's fresh page, and from past the strip once it has history", () => {
    const matchMedia = window.matchMedia.bind(window);
    vi.spyOn(window, "matchMedia").mockImplementation((query) => {
      const list = matchMedia(query);
      if (query === "(display-mode: standalone)") Object.defineProperty(list, "matches", { value: true });
      return list;
    });
    on(iPhone, 1);
    expect(opensFrom(5)).toBe(true);

    on(iPhone, 2);
    expect(opensFrom(5)).toBe(false);
    expect(opensFrom(30)).toBe(true);
  });

  // An overlay's history entry (useBackCloses) stays ahead of the page once it closes: nothing to go back to.
  it("opens from the edge when the only other entries are ahead, as the Navigation API counts them", () => {
    on(iPhone, 2);
    const entries = [{ index: 0 }, { index: 1 }];
    vi.stubGlobal("navigation", { currentEntry: entries[0], canGoBack: false, entries: () => entries });
    expect(opensFrom(5)).toBe(true);

    vi.stubGlobal("navigation", { currentEntry: entries[1], canGoBack: true, entries: () => entries });
    expect(opensFrom(5)).toBe(false);
  });

  // Another site's entries are not the page's to list, so one behind the first entry it lists still counts.
  it("leaves the edge to iOS when history has an entry behind the first one the Navigation API lists", () => {
    on(iPhone, 2);
    const entries = [{ index: 0 }];
    vi.stubGlobal("navigation", { currentEntry: entries[0], canGoBack: false, entries: () => entries });

    expect(opensFrom(5)).toBe(false);
  });

  it("never shows the sheet when Safari takes an edge swipe partway through", () => {
    on(iPhone, 2);
    renderSidebar();
    const shown: Node[] = [];
    const watch = new MutationObserver((records) => {
      for (const record of records) shown.push(...[...record.addedNodes].filter((node) => node.textContent?.includes("A chat")));
    });
    watch.observe(document.body, { childList: true, subtree: true });

    touch("touchstart", 5);
    const moves = [25, 45, 85].map((x) => {
      clock += 16;
      return touch("touchmove", x);
    });
    touch("touchcancel", 85);
    watch.disconnect();

    expect(moves.map((move) => move.defaultPrevented)).toEqual([false, false, false]);
    expect(shown).toEqual([]);
    expect(sheet()).not.toBeInTheDocument();
  });

  // swipe="anywhere" opens from the column past the strip, never from inside it.
  it('leaves the strip to iOS with swipe="anywhere", and opens from the column past it', () => {
    on(iPhone, 2);
    renderChat();
    const column = screen.getByRole("main");

    pan(column, 5, 200);
    expect(sheet()).not.toBeInTheDocument();
    for (const x of [30, 150]) {
      pan(column, x, 200);
      expect(sheet()).toBeInTheDocument();
      act(() => screen.getByRole("button", { name: /^close$/i }).click());
    }
  });
});
