import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useIsMobile, useIsPhone } from "./use-mobile.js";

type Device = { width: number; height: number; pointer: "coarse" | "fine" };

// A media query list as a browser answers it for the device: any comma-separated alternative whose every feature holds.
function matchMediaFor(device: Device) {
  const holds = (feature: string) => {
    const [name = "", value = ""] = feature
      .replace(/[()]/g, "")
      .split(":")
      .map((p) => p.trim());
    if (name === "max-width") return device.width <= Number.parseFloat(value);
    if (name === "max-height") return device.height <= Number.parseFloat(value);
    if (name === "pointer") return device.pointer === value;
    throw new Error(`unknown media feature ${name}`);
  };
  return (query: string) =>
    ({
      matches: query.split(",").some((alt) => alt.split(" and ").every((f) => holds(f.trim()))),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
}

const width = window.innerWidth;
const height = window.innerHeight;
afterEach(() => {
  window.innerWidth = width;
  window.innerHeight = height;
  vi.unstubAllGlobals();
});

function on(device: Device) {
  window.innerWidth = device.width;
  window.innerHeight = device.height;
  vi.stubGlobal("matchMedia", matchMediaFor(device));
}

describe("useIsPhone", () => {
  it.each([
    ["a phone upright", { width: 390, height: 844, pointer: "coarse" }, true, true],
    ["a small phone upright", { width: 375, height: 667, pointer: "coarse" }, true, true],
    // Wider than the phone layout, but a keyboard would cover most of a popover: sheets, beside the wide layout.
    ["a phone on its side", { width: 844, height: 390, pointer: "coarse" }, true, false],
    ["a short desktop window", { width: 1024, height: 400, pointer: "fine" }, false, false],
    ["a tablet", { width: 810, height: 1080, pointer: "coarse" }, false, false],
  ] as const)("on %s is %s, and the layout's useIsMobile %s", (_, device, phone, mobile) => {
    on(device);
    expect(renderHook(() => useIsPhone()).result.current).toBe(phone);
    expect(renderHook(() => useIsMobile()).result.current).toBe(mobile);
  });
});
