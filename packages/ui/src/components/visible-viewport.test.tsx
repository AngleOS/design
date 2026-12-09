import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VisibleViewport } from "./visible-viewport.js";

// A visualViewport whose height, pan and zoom a test sets, as iOS Safari's keyboard and pinch zoom change them.
class FakeVisualViewport extends EventTarget {
  height = 800;
  offsetTop = 0;
  scale = 1;

  change(next: Partial<Pick<FakeVisualViewport, "height" | "offsetTop" | "scale">>, event: string) {
    Object.assign(this, next);
    act(() => {
      this.dispatchEvent(new Event(event));
    });
  }
}

const safeBottom = "var(--safe-bottom, env(safe-area-inset-bottom, 0px))";

function published(property: string) {
  return document.documentElement.style.getPropertyValue(property);
}

function phoneViewport() {
  const viewport = new FakeVisualViewport();
  vi.stubGlobal("visualViewport", viewport);
  vi.stubGlobal("innerHeight", 800);
  return viewport;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// What it publishes for which viewport, keyboard or none: visibleLayout in visible-layout.test.ts.
describe("VisibleViewport", () => {
  it("publishes the visible height, keyboard inset, and sheet safe bottom which follow the keyboard", async () => {
    const viewport = phoneViewport();
    render(<VisibleViewport />);
    expect(published("--visible-height")).toBe("800px");
    expect(published("--keyboard-inset")).toBe("0px");
    expect(published("--sheet-safe-bottom")).toBe(safeBottom);

    viewport.change({ height: 500 }, "resize");
    await waitFor(() => expect(published("--visible-height")).toBe("500px"));
    expect(published("--keyboard-inset")).toBe("300px");
    expect(published("--sheet-safe-bottom")).toBe("0px");

    viewport.change({ height: 800 }, "resize");
    await waitFor(() => expect(published("--visible-height")).toBe("800px"));
    expect(published("--keyboard-inset")).toBe("0px");
    expect(published("--sheet-safe-bottom")).toBe(safeBottom);
  });

  it("measures the keyboard from the layout viewport's bottom while Safari pans the page", async () => {
    const viewport = phoneViewport();
    render(<VisibleViewport />);

    viewport.change({ height: 500, offsetTop: 120 }, "scroll");

    await waitFor(() => expect(published("--keyboard-inset")).toBe("180px"));
  });

  it("leaves the layout alone while the page is pinch-zoomed", async () => {
    const viewport = phoneViewport();
    render(<VisibleViewport />);

    viewport.change({ height: 400, offsetTop: 120, scale: 2 }, "resize");

    await waitFor(() => expect(published("--visible-height")).toBe(""));
    expect(published("--keyboard-inset")).toBe("");
  });

  it("coalesces rapid scroll/resize events per animation frame and skips unchanged rounded values", () => {
    const viewport = phoneViewport();
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    const setProperty = vi.spyOn(document.documentElement.style, "setProperty");

    render(<VisibleViewport />);
    expect(setProperty).toHaveBeenCalledTimes(3);
    setProperty.mockClear();

    // Multiple events in the same frame coalesce to a single rAF callback; sub-pixel noise writes nothing.
    viewport.change({ height: 800.2, offsetTop: 0 }, "scroll");
    viewport.change({ height: 799.8, offsetTop: 10 }, "scroll");
    viewport.change({ height: 800.4, offsetTop: 20 }, "resize");
    expect(frames).toHaveLength(1);

    frames.shift()?.(16);
    expect(setProperty).not.toHaveBeenCalled();

    // When only visible height changes (no keyboard), only --visible-height is written.
    viewport.change({ height: 760.4, offsetTop: 0 }, "resize");
    expect(frames).toHaveLength(1);
    frames.shift()?.(32);
    expect(setProperty).toHaveBeenCalledTimes(1);
    expect(setProperty).toHaveBeenCalledWith("--visible-height", "760px");
  });

  it("stops publishing and cancels pending animation frames when it unmounts", () => {
    const viewport = phoneViewport();
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(42);
    const { unmount } = render(<VisibleViewport />);

    viewport.change({ height: 500 }, "resize");
    unmount();

    expect(cancel).toHaveBeenCalledWith(42);
    expect(published("--visible-height")).toBe("");
    expect(published("--keyboard-inset")).toBe("");
  });
});
