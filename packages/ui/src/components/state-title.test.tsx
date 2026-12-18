import { act, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { StateTitle } from "./state-title.js";

describe("StateTitle", () => {
  it("renders an h1 for level 1 and an h2 for level 2 with data-slot", () => {
    const { rerender } = render(<StateTitle level={1}>Nothing here yet</StateTitle>);
    const h1 = screen.getByRole("heading", { level: 1, name: "Nothing here yet" });
    expect(h1).toHaveAttribute("data-slot", "state-title");

    rerender(<StateTitle level={2}>No matching results</StateTitle>);
    const h2 = screen.getByRole("heading", { level: 2, name: "No matching results" });
    expect(h2).toHaveAttribute("data-slot", "state-title");
  });

  it("suppresses hydration mismatch warnings only when byClock is true", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const hydrateWithMismatch = (byClock: boolean) => {
        const container = document.createElement("div");
        container.innerHTML = renderToString(
          <StateTitle level={1} byClock={byClock}>
            Good morning
          </StateTitle>,
        );
        const heading = container.querySelector("h1");
        expect(heading).not.toBeNull();
        if (heading) heading.textContent = "Good afternoon";

        const onRecoverableError = vi.fn();
        let root: ReturnType<typeof hydrateRoot> | undefined;
        act(() => {
          root = hydrateRoot(
            container,
            <StateTitle level={1} byClock={byClock}>
              Good morning
            </StateTitle>,
            { onRecoverableError },
          );
        });
        act(() => {
          root?.unmount();
        });
        return onRecoverableError.mock.calls.length;
      };

      expect(hydrateWithMismatch(false)).toBeGreaterThan(0);
      expect(hydrateWithMismatch(true)).toBe(0);
    } finally {
      consoleError.mockRestore();
    }
  });
});
