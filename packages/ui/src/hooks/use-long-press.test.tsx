import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pretendHapticDevice } from "../../.storybook/haptic-device.js";
import { HapticsProvider } from "./use-haptics.js";
import { useLongPress } from "./use-long-press.js";

function Pressable({ onPress }: { onPress: () => void }) {
  return (
    <div data-testid="message" {...useLongPress(onPress)}>
      <p>Sales grew every month.</p>
      <textarea aria-label="Note" />
    </div>
  );
}

const at = { clientX: 50, clientY: 20 };

function setUp({ haptics = true }: { haptics?: boolean } = {}) {
  const onPress = vi.fn();
  render(
    <HapticsProvider enabled={haptics}>
      <Pressable onPress={onPress} />
    </HapticsProvider>,
  );
  return { onPress, message: screen.getByTestId("message") };
}

// Lifts the finger and says whether the browser was told not to click.
function lift(target: HTMLElement): boolean {
  const end = createEvent.touchEnd(target, { touches: [] });
  fireEvent(target, end);
  return end.defaultPrevented;
}

// jsdom lays nothing out, so the selection's boxes are given.
function select(text: Node, box: { left: number; top: number; right: number; bottom: number }) {
  const range = document.createRange();
  range.selectNodeContents(text);
  range.getClientRects = () => [box] as unknown as DOMRectList;
  document.getSelection()?.removeAllRanges();
  document.getSelection()?.addRange(range);
}

describe("useLongPress", () => {
  let android: ReturnType<typeof pretendHapticDevice>;
  beforeEach(() => {
    vi.useFakeTimers();
    android = pretendHapticDevice("android");
  });
  afterEach(() => {
    vi.useRealTimers();
    android.undo();
    document.getSelection()?.removeAllRanges();
  });

  it("presses when a finger rests half a second, with a buzz, and the lift makes no click", () => {
    const { onPress, message } = setUp();

    fireEvent.touchStart(message, { touches: [at] });
    vi.advanceTimersByTime(499);
    expect(onPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(onPress).toHaveBeenCalledOnce();
    expect(android.vibrations).toEqual([10]);
    expect(lift(message)).toBe(true);
  });

  it("presses without the buzz when the app turns haptics off", () => {
    const { onPress, message } = setUp({ haptics: false });

    fireEvent.touchStart(message, { touches: [at] });
    vi.advanceTimersByTime(500);

    expect(onPress).toHaveBeenCalledOnce();
    expect(android.vibrations).toEqual([]);
  });

  it("makes no click from the lift when the pressed text was replaced while the finger rested", () => {
    const { message } = setUp();
    const text = screen.getByText("Sales grew every month.");

    fireEvent.touchStart(text, { touches: [at] });
    vi.advanceTimersByTime(500);
    // A reply's plain text gives way to its markdown: the finger lifts from a node no longer in the page.
    text.remove();

    expect(lift(text)).toBe(true);
    expect(message).toBeInTheDocument();
  });

  it("leaves a tap and a scroll alone", () => {
    const { onPress, message } = setUp();

    fireEvent.touchStart(message, { touches: [at] });
    vi.advanceTimersByTime(200);
    expect(lift(message)).toBe(false);

    fireEvent.touchStart(message, { touches: [at] });
    fireEvent.touchMove(message, { touches: [{ clientX: 50, clientY: 40 }] });
    vi.advanceTimersByTime(1000);

    expect(onPress).not.toHaveBeenCalled();
    expect(android.vibrations).toEqual([]);
  });

  it("presses on Android's long-press menu before the timer, and keeps the browser's menu from opening", () => {
    const { onPress, message } = setUp();

    fireEvent.touchStart(message, { touches: [at] });
    const menu = createEvent.contextMenu(message);
    fireEvent(message, menu);

    expect(menu.defaultPrevented).toBe(true);
    expect(onPress).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1000);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("leaves a mouse's right click to the browser", () => {
    const { onPress, message } = setUp();

    const menu = createEvent.contextMenu(message);
    fireEvent(message, menu);

    expect(menu.defaultPrevented).toBe(false);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("leaves a press on selected text to the browser, whose menu copies it", () => {
    const { onPress, message } = setUp();
    const text = screen.getByText("Sales grew every month.");
    select(text, { left: 0, top: 10, right: 120, bottom: 30 });

    fireEvent.touchStart(text, { touches: [at] });
    vi.advanceTimersByTime(1000);
    const menu = createEvent.contextMenu(text);
    fireEvent(text, menu);

    expect(onPress).not.toHaveBeenCalled();
    expect(menu.defaultPrevented).toBe(false);

    // Beside the selection the press is the message's.
    fireEvent.touchStart(message, { touches: [{ clientX: 50, clientY: 60 }] });
    vi.advanceTimersByTime(500);
    expect(onPress).toHaveBeenCalledOnce();
  });

  it("leaves a press in a text field to the browser, whose menu pastes", () => {
    const { onPress } = setUp();
    const note = screen.getByRole("textbox", { name: "Note" });

    fireEvent.touchStart(note, { touches: [at] });
    vi.advanceTimersByTime(1000);

    expect(onPress).not.toHaveBeenCalled();
  });
});
