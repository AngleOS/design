// @vitest-environment node
// The server, where there's no window: a jsdom file can't take its own window away under vitest.config.ts's vm pool.
import { afterEach, expect, it, vi } from "vitest";
import { hapticMode, vibrate } from "./haptics.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("is nothing, and vibrate does nothing, on the server, even where navigator.vibrate is there", () => {
  const vibrations = vi.fn(() => true);
  vi.stubGlobal("navigator", { vibrate: vibrations, maxTouchPoints: 5, userAgent: "Mozilla/5.0 (Linux; Android 16)" });
  expect(typeof window).toBe("undefined");
  expect(hapticMode()).toBeNull();
  expect(vibrate("success")).toBe(false);
  expect(vibrations).not.toHaveBeenCalled();
});
