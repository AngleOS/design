import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VisibleViewport } from "./visible-viewport.js";

function published(property: string) {
  return document.documentElement.style.getPropertyValue(property);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// What the engine publishes for which viewport, keyboard or none: lib/keyboard.test.ts.
describe("VisibleViewport", () => {
  it("runs the keyboard engine while it is mounted", () => {
    vi.stubGlobal("visualViewport", Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 }));
    vi.stubGlobal("innerHeight", 800);
    const { container, unmount } = render(<VisibleViewport />);
    expect(container).toBeEmptyDOMElement();
    expect(published("--visible-height")).toBe("800px");
    expect(published("--visible-top")).toBe("0px");
    expect(published("--keyboard-inset")).toBe("0px");

    unmount();

    expect(published("--visible-height")).toBe("");
  });
});
