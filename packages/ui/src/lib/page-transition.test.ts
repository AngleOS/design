import { act, render, screen } from "@testing-library/react";
import { createElement, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { PageTransition } from "../components/page-transition.js";
import { type NavigationLike, pageTransitionDirection, startPageTransition } from "./page-transition.js";

const navigate = (
  navigationType: NavigationLike["navigationType"],
  index: number,
  hasUAVisualTransition = false,
): NavigationLike => ({ navigationType, hasUAVisualTransition, destination: { index } });

describe("pageTransitionDirection", () => {
  it.each([
    { event: navigate("push", 4), current: 3, want: "forward" },
    { event: navigate("traverse", 2), current: 3, want: "back" },
    { event: navigate("traverse", 0), current: 3, want: "back" },
    { event: navigate("traverse", 4), current: 3, want: "forward" },
    { event: navigate("replace", 3), current: 3, want: null },
    { event: navigate("reload", 3), current: 3, want: null },
    // An entry the navigation doesn't know (another document's) or no current entry: no direction to tell.
    { event: navigate("traverse", -1), current: 3, want: null },
    { event: navigate("traverse", 2), current: -1, want: null },
    { event: navigate("traverse", 3), current: 3, want: null },
    // The browser animated it already (iOS Safari's edge swipe, Android's predictive back): no second slide.
    { event: navigate("traverse", 2, true), current: 3, want: null },
    { event: navigate("push", 4, true), current: 3, want: null },
  ])("$event.navigationType to $event.destination.index from $current is $want", ({ event, current, want }) => {
    expect(pageTransitionDirection(event, current)).toBe(want);
  });

  it("reads the current index from the Navigation API when none is given", () => {
    vi.stubGlobal("navigation", { currentEntry: { index: 5 } });
    try {
      expect(pageTransitionDirection(navigate("traverse", 4))).toBe("back");
    } finally {
      vi.unstubAllGlobals();
    }
    // jsdom has no Navigation API: a traverse has no direction.
    expect(pageTransitionDirection(navigate("traverse", 4))).toBe(null);
  });
});

describe("startPageTransition", () => {
  // jsdom has no document.startViewTransition, as an older browser hasn't: the page changes at once, without an error.
  it("changes the page in a browser without View Transitions, sync or async", async () => {
    expect("startViewTransition" in document).toBe(false);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let go: (page: string) => void = () => {};
    function App() {
      const [page, setPage] = useState("jobs");
      go = setPage;
      return createElement(PageTransition, null, createElement("h1", null, page));
    }
    render(createElement(App));
    expect(screen.getByRole("heading").textContent).toBe("jobs");

    await act(() => startPageTransition("forward", () => go("harbour-road")));
    expect(screen.getByRole("heading").textContent).toBe("harbour-road");
    await act(() =>
      startPageTransition("back", async () => {
        await Promise.resolve();
        go("jobs");
      }),
    );
    expect(screen.getByRole("heading").textContent).toBe("jobs");
    await act(() => startPageTransition(null, () => go("mill-lane")));
    expect(screen.getByRole("heading").textContent).toBe("mill-lane");

    // addTransitionType outside a Transition logs an error; inside one it's silent.
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
