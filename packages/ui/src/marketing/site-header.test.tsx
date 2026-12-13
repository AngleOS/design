import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { observeHeaderOverHero } from "./over-hero.js";
import { SiteHeader } from "./site-header.js";

describe("SiteHeader overHero", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true, writable: true });
  });

  it("renders static dark-over-hero markup on first paint when overHero is set", () => {
    const { container } = render(<SiteHeader sticky overHero brand={<span>Brand</span>} />);
    const header = container.querySelector('[data-slot="site-header"]');
    expect(header).toHaveAttribute("data-over-hero", "top");
    expect(header).toHaveClass("dark");
  });

  it("switches between top, scroll, and light-past-hero as the hero scrolls out of view", () => {
    let rafCb: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCb = cb;
      return 1;
    });

    const header = document.createElement("header");
    header.className = "dark";
    header.setAttribute("data-over-hero", "top");
    Object.defineProperty(header, "offsetHeight", { value: 64, configurable: true });

    const hero = document.createElement("section");
    hero.setAttribute("data-hero", "");
    let heroBottom = 600;
    hero.getBoundingClientRect = () => ({ bottom: heroBottom } as DOMRect);

    document.body.append(header, hero);
    const cleanup = observeHeaderOverHero(header, { hero });

    // Scrolling within the hero switches from "top" to frosted "scroll" while keeping .dark.
    Object.defineProperty(window, "scrollY", { value: 120, configurable: true });
    heroBottom = 480;
    window.dispatchEvent(new Event("scroll"));
    rafCb?.(0);
    expect(header).toHaveClass("dark");
    expect(header).toHaveAttribute("data-over-hero", "scroll");

    // Scrolling past the hero drops .dark and data-over-hero so light pages switch to the light bar.
    Object.defineProperty(window, "scrollY", { value: 620, configurable: true });
    heroBottom = 40;
    window.dispatchEvent(new Event("scroll"));
    rafCb?.(0);
    expect(header).not.toHaveClass("dark");
    expect(header).not.toHaveAttribute("data-over-hero");

    // Returning to y = 0 restores .dark and data-over-hero="top".
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    heroBottom = 600;
    window.dispatchEvent(new Event("scroll"));
    rafCb?.(0);
    expect(header).toHaveClass("dark");
    expect(header).toHaveAttribute("data-over-hero", "top");

    cleanup();
    header.remove();
    hero.remove();
  });
});
