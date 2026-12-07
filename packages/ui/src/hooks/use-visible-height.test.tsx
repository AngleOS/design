import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useVisibleHeight } from "./use-visible-height.js";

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

function visibleHeight() {
  return document.documentElement.style.getPropertyValue("--visible-height");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useVisibleHeight", () => {
  it("publishes the visible height, which shrinks while the keyboard is open", () => {
    const viewport = new FakeVisualViewport();
    vi.stubGlobal("visualViewport", viewport);
    renderHook(() => useVisibleHeight());
    expect(visibleHeight()).toBe("800px");

    viewport.change({ height: 460 }, "resize");

    expect(visibleHeight()).toBe("460px");
  });

  it("scrolls back to the top that Safari pans down to when the keyboard opens", () => {
    const viewport = new FakeVisualViewport();
    vi.stubGlobal("visualViewport", viewport);
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderHook(() => useVisibleHeight());

    viewport.change({ height: 460, offsetTop: 300 }, "scroll");

    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("leaves the layout alone while the page is pinch-zoomed", () => {
    const viewport = new FakeVisualViewport();
    vi.stubGlobal("visualViewport", viewport);
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderHook(() => useVisibleHeight());

    viewport.change({ height: 400, offsetTop: 120, scale: 2 }, "resize");

    expect(visibleHeight()).toBe("");
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("keeps publishing while another user is still mounted", () => {
    vi.stubGlobal("visualViewport", new FakeVisualViewport());
    const first = renderHook(() => useVisibleHeight());
    const second = renderHook(() => useVisibleHeight());

    second.unmount();
    expect(visibleHeight()).toBe("800px");

    first.unmount();
    expect(visibleHeight()).toBe("");
  });

  it("stops publishing when the last user unmounts", () => {
    vi.stubGlobal("visualViewport", new FakeVisualViewport());
    const { unmount } = renderHook(() => useVisibleHeight());

    unmount();

    expect(visibleHeight()).toBe("");
  });
});
