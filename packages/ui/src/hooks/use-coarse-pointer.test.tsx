import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pointerIsCoarse, useCoarsePointer } from "./use-coarse-pointer.js";

// A (pointer: coarse) query whose answer a test changes, as attaching a tablet's trackpad cover does.
class PointerQuery extends EventTarget {
  constructor(public matches: boolean) {
    super();
  }
  change(matches: boolean) {
    this.matches = matches;
    act(() => {
      this.dispatchEvent(new Event("change"));
    });
  }
}

function pointer(coarse: boolean) {
  const query = new PointerQuery(coarse);
  vi.stubGlobal("matchMedia", (media: string) => (media === "(pointer: coarse)" ? query : new PointerQuery(false)));
  return query;
}

function Probe() {
  return <output>{useCoarsePointer() ? "finger" : "mouse"}</output>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useCoarsePointer", () => {
  it("tells a finger from a mouse, and follows the pointer as it changes", () => {
    const query = pointer(true);
    render(<Probe />);
    expect(screen.getByRole("status")).toHaveTextContent("finger");
    expect(pointerIsCoarse()).toBe(true);

    query.change(false);
    expect(screen.getByRole("status")).toHaveTextContent("mouse");
    expect(pointerIsCoarse()).toBe(false);
  });

  it("renders for a mouse on the server", () => {
    pointer(true);
    expect(renderToString(<Probe />)).toContain("mouse");
  });
});
