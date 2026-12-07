// Unit tests for brand-neutral UX helpers: visibleLayout and formatUserError / isNetworkError.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_ERROR_MESSAGE,
  LOCAL_SERVICE_UNREACHABLE_MESSAGE,
  OFFLINE_MESSAGE,
  SMALLEST_KEYBOARD_PX,
  formatUserError,
  isNetworkError,
  visibleLayout,
} from "@angleos/ui";

test("visibleLayout computes visible height, keyboard inset, and sheet safe bottom", () => {
  assert.deepEqual(visibleLayout(844, { height: 844, offsetTop: 0, scale: 1 }), {
    visibleHeight: "844px",
    keyboardInset: "0px",
    sheetSafeBottom: "var(--safe-bottom, env(safe-area-inset-bottom, 0px))",
  });

  // Desktop horizontal scrollbar (< SMALLEST_KEYBOARD_PX) is not treated as a software keyboard.
  assert.deepEqual(visibleLayout(844, { height: 844 - (SMALLEST_KEYBOARD_PX - 1), offsetTop: 0, scale: 1 }), {
    visibleHeight: `${844 - (SMALLEST_KEYBOARD_PX - 1)}px`,
    keyboardInset: "0px",
    sheetSafeBottom: "var(--safe-bottom, env(safe-area-inset-bottom, 0px))",
  });

  // Software keyboard open: bottom sheet drops its safe-area bottom inset because it rests on the keyboard.
  assert.deepEqual(visibleLayout(844, { height: 510, offsetTop: 0, scale: 1 }), {
    visibleHeight: "510px",
    keyboardInset: "334px",
    sheetSafeBottom: "0px",
  });

  // iOS Safari panning reduces the distance from the layout viewport's bottom to the visual viewport's bottom.
  assert.deepEqual(visibleLayout(800, { height: 500, offsetTop: 120, scale: 1 }), {
    visibleHeight: "500px",
    keyboardInset: "180px",
    sheetSafeBottom: "0px",
  });

  // Sub-pixel values round cleanly.
  assert.deepEqual(visibleLayout(800, { height: 799.6, offsetTop: 0.4, scale: 1 }), {
    visibleHeight: "800px",
    keyboardInset: "0px",
    sheetSafeBottom: "var(--safe-bottom, env(safe-area-inset-bottom, 0px))",
  });

  // Pinch zoom leaves the layout alone.
  assert.equal(visibleLayout(800, { height: 400, offsetTop: 120, scale: 2 }), undefined);
  assert.equal(visibleLayout(800, { height: 400, offsetTop: 0, scale: 1.02 }), undefined);
});

test("isNetworkError identifies browser fetch failures and ignores normal errors", () => {
  assert.equal(isNetworkError(new TypeError("Failed to fetch")), true);
  assert.equal(isNetworkError(new TypeError("Load failed")), true);
  assert.equal(isNetworkError(new TypeError("NetworkError when attempting to fetch resource.")), true);
  assert.equal(isNetworkError(new TypeError("Cannot read properties of undefined")), false);
  assert.equal(isNetworkError(new Error("Failed to fetch")), false);
  assert.equal(isNetworkError("Failed to fetch"), false);
});

test("formatUserError never leaks raw fetch messages and supports local service overrides", () => {
  assert.equal(formatUserError(new TypeError("Failed to fetch")), OFFLINE_MESSAGE);
  assert.equal(formatUserError(new TypeError("Load failed")), OFFLINE_MESSAGE);
  assert.equal(formatUserError(new TypeError("NetworkError when attempting to fetch resource.")), OFFLINE_MESSAGE);
  assert.equal(formatUserError(new TypeError("Failed to fetch"), { offlineMessage: "No signal." }), "No signal.");

  // Local / loopback runtimes do not depend on internet connectivity, and unrelated TypeError bugs are not mislabelled.
  assert.equal(formatUserError(new TypeError("Failed to fetch"), { localService: true }), LOCAL_SERVICE_UNREACHABLE_MESSAGE);
  assert.equal(
    formatUserError(new TypeError("Failed to fetch"), {
      localService: true,
      localServiceMessage: "Desktop daemon stopped.",
    }),
    "Desktop daemon stopped.",
  );
  assert.equal(
    formatUserError(new TypeError("Cannot read properties of undefined"), { localService: true }),
    "Cannot read properties of undefined",
  );

  // Plain application errors pass through; empty or raw-fetch strings fall back cleanly.
  assert.equal(formatUserError(new Error("Project name is already taken.")), "Project name is already taken.");
  assert.equal(formatUserError(new Error("   ")), DEFAULT_ERROR_MESSAGE);
  assert.equal(formatUserError(new Error("Failed to fetch")), DEFAULT_ERROR_MESSAGE);
  assert.equal(formatUserError("Failed to fetch"), DEFAULT_ERROR_MESSAGE);
  assert.equal(formatUserError("Rate limit exceeded."), "Rate limit exceeded.");
  assert.equal(formatUserError(null), DEFAULT_ERROR_MESSAGE);
  assert.equal(formatUserError(undefined, { fallbackMessage: "Try again later." }), "Try again later.");
});
