import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useVisibleHeight } from "./use-visible-height.js";

function visibleHeight() {
  return document.documentElement.style.getPropertyValue("--visible-height");
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// What the engine publishes for which viewport, keyboard or none: lib/keyboard.test.ts.
describe("useVisibleHeight", () => {
  it("runs the keyboard engine while another user is still mounted", () => {
    vi.stubGlobal("visualViewport", Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 }));
    const first = renderHook(() => useVisibleHeight());
    const second = renderHook(() => useVisibleHeight());

    second.unmount();
    expect(visibleHeight()).toBe("800px");

    first.unmount();
    expect(visibleHeight()).toBe("");
  });

  it("never scrolls the page back to the top", () => {
    const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderHook(() => useVisibleHeight());

    Object.assign(viewport, { height: 460, offsetTop: 300 });
    viewport.dispatchEvent(new Event("scroll"));

    expect(scrollTo).not.toHaveBeenCalled();
  });
});
