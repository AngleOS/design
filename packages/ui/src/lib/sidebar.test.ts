import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  clampSidebarWidth,
  maxSidebarWidth,
  SIDEBAR_WIDTH_REM,
  SIDEBAR_WIDTH_STORAGE_KEY,
  sidebarWidthCss,
  sidebarWidthScript,
  storedSidebarWidth,
} from "./sidebar.js";

const key = SIDEBAR_WIDTH_STORAGE_KEY;

function stubStorage(stored: string | null) {
  vi.stubGlobal("localStorage", { getItem: (name: string) => (name === key ? stored : null) });
}

// What the inline script sets on <html> for a stored value; undefined when it leaves the stylesheet's default.
function runScript(stored: string | null): string | undefined {
  stubStorage(stored);
  let set: string | undefined;
  const document = {
    documentElement: {
      style: { setProperty: (_name: string, value: string) => (set = value) },
    },
  };
  new Function("document", sidebarWidthScript)(document);
  return set;
}

describe("clampSidebarWidth", () => {
  it.each([
    { rem: 5, maxRem: 28, want: 12 },
    { rem: 12, maxRem: 28, want: 12 },
    { rem: 18.126, maxRem: 28, want: 18.13 },
    { rem: 40, maxRem: 28, want: 28 },
    { rem: 26, maxRem: 20, want: 20 },
  ])("$rem under a limit of $maxRem is $want", ({ rem, maxRem, want }) => {
    expect(clampSidebarWidth(rem, maxRem)).toBe(want);
  });
});

describe("maxSidebarWidth", () => {
  it.each([
    { name: "a wide window keeps the fixed limit", windowPx: 1920, rootPx: 16, want: 28 },
    { name: "an iPad takes 40% of its width", windowPx: 810, rootPx: 16, want: 20.25 },
    { name: "larger text leaves fewer rems", windowPx: 810, rootPx: 20, want: 16.2 },
    { name: "never below the minimum", windowPx: 300, rootPx: 16, want: 12 },
  ])("$name", ({ windowPx, rootPx, want }) => {
    expect(maxSidebarWidth(windowPx, rootPx)).toBe(want);
  });
});

describe("storedSidebarWidth", () => {
  it.each([
    { name: "nothing stored", stored: null, want: SIDEBAR_WIDTH_REM.default },
    { name: "a stored width", stored: "20.5", want: 20.5 },
    { name: "too narrow", stored: "2", want: SIDEBAR_WIDTH_REM.min },
    { name: "too wide", stored: "900", want: SIDEBAR_WIDTH_REM.max },
    { name: "garbage", stored: "wide", want: SIDEBAR_WIDTH_REM.default },
    { name: "a malformed number", stored: "1.2.3", want: SIDEBAR_WIDTH_REM.default },
  ])("$name", ({ stored, want }) => {
    stubStorage(stored);

    expect(storedSidebarWidth()).toBe(want);
  });

  it("falls back to the default where storage throws", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
    });

    expect(storedSidebarWidth()).toBe(SIDEBAR_WIDTH_REM.default);
  });
});

describe("sidebarWidthScript", () => {
  it("sets the stored width before first paint", () => {
    expect(runScript("20.5")).toBe(sidebarWidthCss(20.5));
  });

  it.each([null, "", "wide", "1.2.3", "1rem);x:y"])(
    "leaves the default for the stored value %j, as a bad value would void the variable",
    (stored) => {
      expect(runScript(stored)).toBeUndefined();
    },
  );

  it("keeps a width beyond the limits inside them through the CSS clamp", () => {
    expect(runScript("900")).toBe("clamp(12rem, 900rem, min(28rem, 40vw))");
  });
});

it("the stylesheet's default is the same clamp as a stored width's", () => {
  const css = readFileSync("styles.css", "utf8");
  expect(css).toContain(`--sidebar-width: ${sidebarWidthCss(SIDEBAR_WIDTH_REM.default)};`);
});
