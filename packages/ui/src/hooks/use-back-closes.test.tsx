import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useBackCloses } from "./use-back-closes.js";

function Overlay({ kind, open, onClose }: { kind: string; open: boolean; onClose: () => void }) {
  useBackCloses(kind, open, onClose);
  return null;
}

const state = () => (window.history.state ?? {}) as Record<string, unknown>;

// The next history step, once its listeners have run. It waits for the step itself, not until a deadline: jsdom takes
// each one several timers on, which a loaded runner can run seconds late (design#93).
const popped = () =>
  new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));

// Each test has overlays of its own kinds: an entry's removal runs a task after the test that left it.
describe("useBackCloses", () => {
  it("gives an open overlay a history entry, so going back closes it rather than the page", async () => {
    const close = vi.fn();
    const path = window.location.pathname;
    render(<Overlay kind="viewer" open onClose={close} />);
    expect(state().viewer).toBe(true);

    const step = popped();
    window.history.back();

    await step;
    expect(close).toHaveBeenCalledOnce();
    expect(window.location.pathname).toBe(path);
  });

  it("takes its entry back off when it closes another way", async () => {
    const close = vi.fn();
    const { rerender } = render(<Overlay kind="lightbox" open onClose={close} />);
    expect(state().lightbox).toBe(true);

    const step = popped();
    rerender(<Overlay kind="lightbox" open={false} onClose={close} />);

    await step;
    expect(state().lightbox).toBeUndefined();
    expect(close).not.toHaveBeenCalled();
  });

  it("closes only the overlay on top when going back from one opened over another", async () => {
    const closeSheet = vi.fn();
    const closeImage = vi.fn();
    render(
      <>
        <Overlay kind="sheet" open onClose={closeSheet} />
        <Overlay kind="image" open onClose={closeImage} />
      </>,
    );
    expect(state()).toMatchObject({ sheet: true, image: true });

    const step = popped();
    window.history.back();

    await step;
    expect(closeImage).toHaveBeenCalledOnce();
    expect(closeSheet).not.toHaveBeenCalled();
    expect(state().sheet).toBe(true);
  });
});
