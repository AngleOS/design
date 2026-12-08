import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
});

// findBy* and waitFor give up after 1 s by default, which a loaded CI or agent host can take over one async render.
configure({ asyncUtilTimeout: 5000 });

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  const matchesFeature = (feature: string) => {
    const [name = "", value = ""] = feature
      .replace(/[()]/g, "")
      .split(":")
      .map((part) => part.trim());
    if (name === "max-width") return window.innerWidth <= Number.parseFloat(value);
    if (name === "min-width") return window.innerWidth >= Number.parseFloat(value);
    if (name === "max-height") return window.innerHeight <= Number.parseFloat(value);
    if (name === "min-height") return window.innerHeight >= Number.parseFloat(value);
    if (name === "pointer") return value === "fine";
    return false;
  };
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query
        .split(",")
        .some((alt) => alt.split(" and ").every((feature) => matchesFeature(feature.trim()))),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

if (typeof Element !== "undefined" && typeof Element.prototype.scrollIntoView !== "function") {
  Element.prototype.scrollIntoView = () => {};
}
