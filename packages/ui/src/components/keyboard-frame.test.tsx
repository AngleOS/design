import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeyboardFrame, KeyboardFrameBody, KeyboardFrameFooter } from "./keyboard-frame.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubResizeObserver() {
  const observed = new Set<Element>();
  let callback: ResizeObserverCallback | undefined;
  class FakeResizeObserver {
    constructor(cb: ResizeObserverCallback) {
      callback = cb;
    }
    observe(target: Element) {
      observed.add(target);
    }
    unobserve(target: Element) {
      observed.delete(target);
    }
    disconnect() {
      observed.clear();
    }
  }
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  return {
    observed,
    trigger() {
      callback?.([], {} as ResizeObserver);
    },
  };
}

describe("KeyboardFrame", () => {
  it("follows to the end when the body shrinks (a growing composer), unless the reader scrolled back", () => {
    const ro = stubResizeObserver();
    render(
      <KeyboardFrame>
        <KeyboardFrameBody role="log" aria-label="Messages">
          <div>Message 1</div>
        </KeyboardFrameBody>
        <KeyboardFrameFooter>Footer</KeyboardFrameFooter>
      </KeyboardFrame>,
    );

    const log = screen.getByRole("log", { name: "Messages" });
    expect(ro.observed.has(log)).toBe(true);

    let scrollHeight = 600;
    let clientHeight = 400;
    let scrollTop = 200;
    Object.defineProperties(log, {
      scrollHeight: { get: () => scrollHeight, configurable: true },
      clientHeight: { get: () => clientHeight, configurable: true },
      scrollTop: {
        get: () => scrollTop,
        set: (v: number) => {
          scrollTop = v;
        },
        configurable: true,
      },
    });
    const scrollTo = vi.fn(({ top }: { top?: number }) => {
      if (top !== undefined) scrollTop = Math.min(top, scrollHeight - clientHeight);
    });
    log.scrollTo = scrollTo as unknown as typeof log.scrollTo;

    // Composer grows by 80 px, shrinking the body's clientHeight while the reader is at the end.
    clientHeight = 320;
    act(() => ro.trigger());
    expect(scrollTo).toHaveBeenCalledWith({ top: 600, behavior: "smooth" });
    expect(scrollTop).toBe(280);
    fireEvent.scroll(log);

    // Reader scrolls up to read earlier messages: a further composer growth leaves their place alone.
    scrollTo.mockClear();
    scrollTop = 40;
    fireEvent.scroll(log);
    clientHeight = 260;
    act(() => ro.trigger());
    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollTop).toBe(40);
  });

  it("keeps --keyboard-inset and --visible-top in one pan-invariant translate on KeyboardFrameFooter", () => {
    const { container } = render(
      <KeyboardFrame>
        <KeyboardFrameBody>Body</KeyboardFrameBody>
        <KeyboardFrameFooter>Footer</KeyboardFrameFooter>
      </KeyboardFrame>,
    );
    const footer = container.querySelector("[data-slot=keyboard-frame-footer]") as HTMLElement;
    const classes = footer.className.split(/\s+/);
    expect(classes).toContain("-translate-y-[calc(var(--keyboard-inset,0px)+var(--visible-top,0px))]");
    expect(classes.some((c) => c.startsWith("bottom-"))).toBe(false);
  });
});
