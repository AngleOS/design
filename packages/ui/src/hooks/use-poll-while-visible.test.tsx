import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePollWhileVisible } from "./use-poll-while-visible.js";

let hidden = false;

function setHidden(next: boolean) {
  hidden = next;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  hidden = false;
  vi.useFakeTimers();
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, "hidden");
});

describe("usePollWhileVisible", () => {
  it("polls on its interval while active", () => {
    const poll = vi.fn();
    const { rerender } = renderHook(({ active }) => usePollWhileVisible(poll, active, 1000), {
      initialProps: { active: true },
    });

    vi.advanceTimersByTime(3000);
    expect(poll).toHaveBeenCalledTimes(3);

    rerender({ active: false });
    vi.advanceTimersByTime(3000);
    expect(poll).toHaveBeenCalledTimes(3);
  });

  it("doesn't poll a hidden tab, and polls at once when it's shown again", () => {
    const poll = vi.fn();
    renderHook(() => usePollWhileVisible(poll, true, 1000));

    setHidden(true);
    vi.advanceTimersByTime(5000);
    expect(poll).not.toHaveBeenCalled();

    setHidden(false);
    expect(poll).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1000);
    expect(poll).toHaveBeenCalledTimes(2);
  });

  it("calls the latest poll it was given", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ poll }) => usePollWhileVisible(poll, true, 1000), {
      initialProps: { poll: first },
    });

    rerender({ poll: second });
    vi.advanceTimersByTime(1000);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });
});
