import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prefersReducedMotion, useReducedMotion } from "./use-reduced-motion.js";

// A (prefers-reduced-motion: reduce) query whose answer a test changes, as toggling the OS accessibility setting does.
class MotionQuery extends EventTarget {
  listeners = 0;

  constructor(public matches: boolean) {
    super();
  }

  override addEventListener(...args: Parameters<EventTarget["addEventListener"]>) {
    this.listeners += 1;
    super.addEventListener(...args);
  }

  override removeEventListener(...args: Parameters<EventTarget["removeEventListener"]>) {
    this.listeners -= 1;
    super.removeEventListener(...args);
  }

  change(matches: boolean) {
    this.matches = matches;
    act(() => {
      this.dispatchEvent(new Event("change"));
    });
  }
}

function reducedMotion(reduced: boolean) {
  const query = new MotionQuery(reduced);
  vi.stubGlobal("matchMedia", (media: string) =>
    media === "(prefers-reduced-motion: reduce)" ? query : new MotionQuery(false),
  );
  return query;
}

function Probe() {
  return <output>{useReducedMotion() ? "reduced" : "full"}</output>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useReducedMotion", () => {
  it("reads the preference and follows it as the system setting changes", () => {
    const query = reducedMotion(true);
    const { unmount } = render(<Probe />);
    expect(screen.getByRole("status")).toHaveTextContent("reduced");
    expect(prefersReducedMotion()).toBe(true);
    expect(query.listeners).toBe(1);

    query.change(false);
    expect(screen.getByRole("status")).toHaveTextContent("full");
    expect(prefersReducedMotion()).toBe(false);

    query.change(true);
    expect(screen.getByRole("status")).toHaveTextContent("reduced");
    expect(prefersReducedMotion()).toBe(true);

    unmount();
    expect(query.listeners).toBe(0);
  });

  it("renders with motion on (false) on the server", () => {
    reducedMotion(true);
    expect(renderToString(<Probe />)).toContain("full");
  });

  it("returns false when matchMedia is unavailable", () => {
    vi.stubGlobal("matchMedia", undefined);
    render(<Probe />);
    expect(screen.getByRole("status")).toHaveTextContent("full");
    expect(prefersReducedMotion()).toBe(false);
  });
});
