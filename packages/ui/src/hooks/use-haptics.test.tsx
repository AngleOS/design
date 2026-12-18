import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { pretendHapticDevice } from "../../.storybook/haptic-device.js";
import { HapticsProvider, useHaptics } from "./use-haptics.js";

let undo: (() => void) | undefined;

afterEach(() => {
  undo?.();
  undo = undefined;
});

function Probe() {
  const { mode, level, play } = useHaptics();
  return (
    <div>
      <span data-testid="state">{`${level}:${mode ?? "none"}`}</span>
      <button type="button" onClick={() => play("success")}>
        Play
      </button>
    </div>
  );
}

describe("HapticsProvider and useHaptics", () => {
  it("defaults to selection level and propagates explicit levels", () => {
    const device = pretendHapticDevice("android");
    undo = device.undo;

    const { rerender } = render(<Probe />);
    expect(screen.getByTestId("state")).toHaveTextContent("selection:vibrate");

    rerender(
      <HapticsProvider level="all">
        <Probe />
      </HapticsProvider>,
    );
    expect(screen.getByTestId("state")).toHaveTextContent("all:vibrate");

    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(device.vibrations).toEqual([[15, 60, 25]]);
  });

  it("silences mode and play() when level is off or enabled is false", () => {
    const device = pretendHapticDevice("android");
    undo = device.undo;

    const { rerender } = render(
      <HapticsProvider level="off">
        <Probe />
      </HapticsProvider>,
    );
    expect(screen.getByTestId("state")).toHaveTextContent("off:none");
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(device.vibrations).toEqual([]);

    rerender(
      <HapticsProvider level="all" enabled={false}>
        <Probe />
      </HapticsProvider>,
    );
    expect(screen.getByTestId("state")).toHaveTextContent("off:none");
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(device.vibrations).toEqual([]);
  });
});
