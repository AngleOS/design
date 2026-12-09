import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useBackCloses } from "./use-back-closes.js";

function Overlay({ kind, open, onClose }: { kind: string; open: boolean; onClose: () => void }) {
  useBackCloses(kind, open, onClose);
  return null;
}

const state = () => (window.history.state ?? {}) as Record<string, unknown>;

// Each test has overlays of its own kinds: an entry's removal runs a task after the test that left it.
describe("useBackCloses", () => {
  it("gives an open overlay a history entry, so going back closes it rather than the page", async () => {
    const close = vi.fn();
    const path = window.location.pathname;
    render(<Overlay kind="viewer" open onClose={close} />);
    expect(state().viewer).toBe(true);

    window.history.back();

    await waitFor(() => expect(close).toHaveBeenCalledOnce());
    expect(window.location.pathname).toBe(path);
  });

  it("takes its entry back off when it closes another way", async () => {
    const close = vi.fn();
    const { rerender } = render(<Overlay kind="lightbox" open onClose={close} />);
    expect(state().lightbox).toBe(true);

    rerender(<Overlay kind="lightbox" open={false} onClose={close} />);

    await waitFor(() => expect(state().lightbox).toBeUndefined());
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

    window.history.back();

    await waitFor(() => expect(closeImage).toHaveBeenCalledOnce());
    expect(closeSheet).not.toHaveBeenCalled();
    expect(state().sheet).toBe(true);
  });
});
