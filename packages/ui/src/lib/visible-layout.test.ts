import { describe, expect, it } from "vitest";
import { visibleLayout } from "./visible-layout.js";

const noKeyboard = { keyboardInset: "0px", sheetSafeBottom: "var(--safe-bottom, env(safe-area-inset-bottom, 0px))" };

describe("visibleLayout", () => {
  it("a visual viewport as tall as the page", () => {
    expect(visibleLayout(800, { height: 800, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "800px",
      ...noKeyboard,
    });
  });

  it("a keyboard covering the bottom of the page", () => {
    expect(visibleLayout(800, { height: 500, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "500px",
      keyboardInset: "300px",
      sheetSafeBottom: "0px",
    });
  });

  it("a keyboard while Safari pans the page down", () => {
    expect(visibleLayout(800, { height: 500, offsetTop: 120, scale: 1 })).toEqual({
      visibleHeight: "500px",
      keyboardInset: "180px",
      sheetSafeBottom: "0px",
    });
  });

  it("a desktop's horizontal scrollbar, which innerHeight counts", () => {
    expect(visibleLayout(800, { height: 785, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "785px",
      ...noKeyboard,
    });
  });

  it("99 px covered, just under the smallest keyboard", () => {
    expect(visibleLayout(800, { height: 701, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "701px",
      ...noKeyboard,
    });
  });

  it("100 px covered, the smallest keyboard", () => {
    expect(visibleLayout(800, { height: 700, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "700px",
      keyboardInset: "100px",
      sheetSafeBottom: "0px",
    });
  });

  it("101 px covered, just over the smallest keyboard", () => {
    expect(visibleLayout(800, { height: 699, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "699px",
      keyboardInset: "101px",
      sheetSafeBottom: "0px",
    });
  });

  it("sub-pixel heights, rounded to whole pixels", () => {
    expect(visibleLayout(800, { height: 500.4, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "500px",
      keyboardInset: "300px",
      sheetSafeBottom: "0px",
    });
  });

  it("a visual viewport taller than the page", () => {
    expect(visibleLayout(800, { height: 820, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "820px",
      ...noKeyboard,
    });
  });

  it("no height at all", () => {
    expect(visibleLayout(0, { height: 0, offsetTop: 0, scale: 1 })).toEqual({
      visibleHeight: "0px",
      ...noKeyboard,
    });
  });

  it("a scale of 1.005, within a pinch zoom's tolerance", () => {
    expect(visibleLayout(800, { height: 800, offsetTop: 0, scale: 1.005 })).toEqual({
      visibleHeight: "800px",
      ...noKeyboard,
    });
  });

  it("a scale of 1.01, which floating point puts just past the tolerance", () => {
    expect(visibleLayout(800, { height: 800, offsetTop: 0, scale: 1.01 })).toEqual(undefined);
  });

  it("a page pinch-zoomed in", () => {
    expect(visibleLayout(800, { height: 400, offsetTop: 120, scale: 2 })).toEqual(undefined);
  });

  it("a page pinch-zoomed out", () => {
    expect(visibleLayout(800, { height: 800, offsetTop: 0, scale: 0.98 })).toEqual(undefined);
  });
});
