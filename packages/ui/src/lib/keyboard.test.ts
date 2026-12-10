import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isTextEntry,
  KEYBOARD_SLACK_PX,
  keyboardLayout,
  keyboardSnapshot,
  REVEAL_FALLBACK_MS,
  startKeyboard,
  subscribeKeyboard,
} from "./keyboard.js";

// A visualViewport whose height, pan and zoom a test sets, as iOS Safari's keyboard and pinch zoom change them.
class FakeVisualViewport extends EventTarget {
  height = 800;
  offsetTop = 0;
  scale = 1;

  change(next: Partial<Pick<FakeVisualViewport, "height" | "offsetTop" | "scale">>, event = "resize") {
    Object.assign(this, next);
    this.dispatchEvent(new Event(event));
  }
}

function published(property: string) {
  return document.documentElement.style.getPropertyValue(property);
}

// Animation frames a test runs when it chooses, so it sees what one frame writes.
let frames: FrameRequestCallback[];
function nextFrame() {
  const run = frames;
  frames = [];
  for (const callback of run) callback(performance.now());
}

let viewport: FakeVisualViewport;
let stops: (() => void)[];
function start() {
  const stop = startKeyboard();
  stops.push(stop);
  return stop;
}

function touch() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: coarse)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function field(type = "text") {
  const input = document.createElement("input");
  input.type = type;
  document.body.append(input);
  return input;
}

beforeEach(() => {
  frames = [];
  stops = [];
  viewport = new FakeVisualViewport();
  vi.stubGlobal("visualViewport", viewport);
  vi.stubGlobal("innerHeight", 800);
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
});

afterEach(() => {
  for (const stop of stops) stop();
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("keyboardLayout", () => {
  const layout = (height: number, offsetTop: number, editing: boolean, overlay?: number) =>
    keyboardLayout({ layoutHeight: 800, viewport: { height, offsetTop, scale: 1 }, editing, overlay });

  it("is closed with nothing between the viewports", () => {
    expect(layout(800, 0, true)).toEqual({ open: false, inset: 0, visibleHeight: 800, visibleTop: 0 });
  });

  it("measures the keyboard from the layout viewport's bottom while Safari pans the page", () => {
    expect(layout(500, 120, true)).toEqual({ open: true, inset: 180, visibleHeight: 500, visibleTop: 120 });
  });

  it("counts a keyboard only while a text field has focus: a toolbar collapsing is not one", () => {
    expect(layout(500, 0, false)).toEqual({ open: false, inset: 0, visibleHeight: 500, visibleTop: 0 });
  });

  it("reads a gap of a few pixels as rounding, and an iPad's shortcut bar as a keyboard", () => {
    expect(layout(800 - KEYBOARD_SLACK_PX + 1, 0, true)?.open).toBe(false);
    expect(layout(745, 0, true)).toMatchObject({ open: true, inset: 55 });
  });

  it("takes the keyboard's own height when the browser reports it, focus or not", () => {
    expect(layout(800, 0, false, 320)).toMatchObject({ open: true, inset: 320 });
  });

  it("leaves the layout alone while the page is pinch-zoomed", () => {
    expect(keyboardLayout({ layoutHeight: 800, viewport: { height: 400, offsetTop: 0, scale: 2 }, editing: true })).toBe(
      undefined,
    );
  });
});

describe("isTextEntry", () => {
  it.each([
    ["text", true],
    ["search", true],
    ["email", true],
    ["checkbox", false],
    ["button", false],
    ["range", false],
  ])("an input of type %s takes typing: %s", (type, expected) => {
    expect(isTextEntry(field(type))).toBe(expected);
  });

  it("takes a textarea and an editable element, not a read-only field or a button", () => {
    expect(isTextEntry(document.createElement("textarea"))).toBe(true);
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    document.body.append(editable);
    expect(isTextEntry(editable)).toBe(true);
    const readOnly = field();
    readOnly.readOnly = true;
    expect(isTextEntry(readOnly)).toBe(false);
    expect(isTextEntry(document.createElement("button"))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });
});

describe("the keyboard engine", () => {
  it("publishes at once, then once a frame and only what changed", () => {
    const setProperty = vi.spyOn(document.documentElement.style, "setProperty");
    start();
    expect(published("--visible-height")).toBe("800px");
    expect(published("--visible-top")).toBe("0px");
    expect(published("--keyboard-inset")).toBe("0px");
    expect(published("--sheet-safe-bottom")).toBe("var(--safe-bottom, env(safe-area-inset-bottom, 0px))");
    setProperty.mockClear();

    viewport.change({ height: 800.3 }, "scroll");
    viewport.change({ height: 760, offsetTop: 0 });
    viewport.change({ height: 760.2 }, "scroll");
    expect(frames).toHaveLength(1);
    nextFrame();

    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty).toHaveBeenCalledWith("--visible-height", "760px");
  });

  it("opens when a text field has focus and the visual viewport shrinks, and closes with the focus", () => {
    const input = field();
    start();
    input.focus();
    viewport.change({ height: 460, offsetTop: 40 });
    nextFrame();
    expect(published("--keyboard-inset")).toBe("300px");
    expect(published("--visible-top")).toBe("40px");
    expect(published("--sheet-safe-bottom")).toBe("0px");
    expect(document.documentElement.dataset.keyboard).toBe("open");
    expect(keyboardSnapshot()).toEqual({ open: true, inset: 300, visibleHeight: 460, visibleTop: 40 });

    input.blur();
    nextFrame();
    expect(published("--keyboard-inset")).toBe("0px");
    expect(document.documentElement.dataset.keyboard).toBeUndefined();
  });

  it("tells its subscribers when what it publishes changes", () => {
    const input = field();
    start();
    const listener = vi.fn();
    const unsubscribe = subscribeKeyboard(listener);
    input.focus();
    viewport.change({ height: 460 });
    nextFrame();
    expect(listener).toHaveBeenCalledTimes(1);
    viewport.change({ height: 460.2 });
    nextFrame();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("keeps what it published while the page is pinch-zoomed", () => {
    const input = field();
    start();
    input.focus();
    viewport.change({ height: 460 });
    nextFrame();
    viewport.change({ height: 200, offsetTop: 300, scale: 2.5 });
    nextFrame();
    expect(published("--visible-height")).toBe("460px");
    expect(published("--keyboard-inset")).toBe("340px");
  });

  it("takes the VirtualKeyboard API's rectangle when the app overlays the keyboard", () => {
    const keyboard = Object.assign(new EventTarget(), {
      overlaysContent: true,
      boundingRect: { height: 0 } as DOMRectReadOnly,
    });
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { virtualKeyboard: keyboard }));
    start();
    keyboard.boundingRect = { height: 280 } as DOMRectReadOnly;
    keyboard.dispatchEvent(new Event("geometrychange"));
    nextFrame();
    expect(published("--keyboard-inset")).toBe("280px");
  });

  it("runs while anything uses it, and the last stop removes what it published", () => {
    const first = start();
    const second = start();
    second();
    second();
    expect(published("--visible-height")).toBe("800px");
    first();
    expect(published("--visible-height")).toBe("");
    expect(published("--keyboard-inset")).toBe("");
    expect(published("--visible-top")).toBe("");
  });

  it("never scrolls the page back to the top", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const input = field();
    start();
    input.focus();
    viewport.change({ height: 460, offsetTop: 300 }, "scroll");
    nextFrame();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("revealing the focused field", () => {
  it("scrolls it into view once, after the keyboard has opened", () => {
    touch();
    const input = field();
    const scrollIntoView = vi.spyOn(input, "scrollIntoView");
    start();
    input.focus();
    expect(scrollIntoView).not.toHaveBeenCalled();

    viewport.change({ height: 460 });
    nextFrame();
    nextFrame();
    viewport.change({ height: 440 });
    nextFrame();
    nextFrame();

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest", behavior: "smooth" });
  });

  it("reveals it anyway when nothing resizes (a hardware keyboard)", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    touch();
    const input = field();
    const scrollIntoView = vi.spyOn(input, "scrollIntoView");
    start();
    input.focus();
    vi.advanceTimersByTime(REVEAL_FALLBACK_MS);
    nextFrame();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("leaves it alone once the reader touches the page", () => {
    touch();
    const input = field();
    const scrollIntoView = vi.spyOn(input, "scrollIntoView");
    start();
    input.focus();
    document.dispatchEvent(new Event("touchstart"));
    viewport.change({ height: 460 });
    nextFrame();
    nextFrame();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("leaves it to the browser with a mouse", () => {
    const input = field();
    const scrollIntoView = vi.spyOn(input, "scrollIntoView");
    start();
    input.focus();
    viewport.change({ height: 460 });
    nextFrame();
    nextFrame();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("jumps rather than glides for a reader who asked for less motion", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(pointer: coarse)" || query === "(prefers-reduced-motion: reduce)",
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const input = field();
    const scrollIntoView = vi.spyOn(input, "scrollIntoView");
    start();
    input.focus();
    viewport.change({ height: 460 });
    nextFrame();
    nextFrame();
    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: "auto" }));
  });
});
