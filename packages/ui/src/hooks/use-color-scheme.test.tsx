import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ColorSchemeToggle } from "../components/color-scheme-toggle.js";
import {
  COLOR_SCHEME_STORAGE_KEY,
  type ColorSchemeDefault,
  colorSchemeScript,
  forgetColorScheme,
} from "../lib/color-scheme.js";
import { useColorScheme } from "./use-color-scheme.js";

const root = document.documentElement;

// The OS's setting, which the test can change while a page is open.
function system(dark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    get matches() {
      return dark;
    },
    media: "(prefers-color-scheme: dark)",
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal("matchMedia", (q: string) =>
    q === query.media ? query : { matches: false, addEventListener() {}, removeEventListener() {} },
  );
  return {
    turn(next: boolean) {
      dark = next;
      for (const listener of listeners) listener();
    },
  };
}

// What the inline <head> script does to a fresh page.
function load(defaultScheme?: ColorSchemeDefault) {
  new Function(colorSchemeScript(defaultScheme))();
}

const blockStorage = () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("denied", "SecurityError");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("denied", "SecurityError");
  });
};

beforeEach(() => {
  document.head.insertAdjacentHTML(
    "beforeend",
    '<style id="theme">:root{--background:#fafafa}.dark{--background:#111111}</style>',
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  forgetColorScheme();
  root.className = "";
  root.removeAttribute("style");
  for (const el of document.head.querySelectorAll('#theme, meta[name="theme-color"]')) el.remove();
  vi.unstubAllGlobals();
});

describe("colorSchemeScript", () => {
  it.each(["light", "dark", "system"] as const)("is at most 400 bytes with the %s default", (d) => {
    expect(new TextEncoder().encode(colorSchemeScript(d)).length).toBeLessThanOrEqual(400);
  });

  it("opens light by default, even on a dark system", () => {
    system(true);
    load();
    expect(root).not.toHaveClass("dark");
    expect(root.style.colorScheme).toBe("light");
  });

  it("opens dark with the dark default", () => {
    system(false);
    load("dark");
    expect(root).toHaveClass("dark");
    expect(root.style.colorScheme).toBe("dark");
  });

  it("follows the system with the system default", () => {
    system(true);
    load("system");
    expect(root).toHaveClass("dark");
    system(false);
    load("system");
    expect(root).not.toHaveClass("dark");
  });

  it("applies a stored choice over any default", () => {
    system(false);
    localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, "dark");
    load("light");
    expect(root).toHaveClass("dark");
    localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, "light");
    system(true);
    load("system");
    expect(root).not.toHaveClass("dark");
  });

  it("falls back to the default when storage holds junk or throws", () => {
    system(true);
    localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, "purple");
    load("light");
    expect(root).not.toHaveClass("dark");
    blockStorage();
    load("dark");
    expect(root).toHaveClass("dark");
  });
});

describe("useColorScheme", () => {
  it("reads the scheme the head script applied", () => {
    system(false);
    localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, "dark");
    load();
    expect(renderHook(() => useColorScheme()).result.current.scheme).toBe("dark");
  });

  it("applies and remembers a choice, with the browser's theme colour", async () => {
    system(false);
    load();
    const { result } = renderHook(() => useColorScheme());
    expect(result.current.scheme).toBe("light");
    expect(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe("#fafafa");

    act(() => result.current.setScheme("dark"));

    await waitFor(() => expect(result.current.scheme).toBe("dark"));
    expect(root).toHaveClass("dark");
    expect(root.style.colorScheme).toBe("dark");
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe("dark");
    expect(document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content).toBe("#111111");
  });

  it("follows the system live until the user picks", async () => {
    const os = system(false);
    load("system");
    const { result } = renderHook(() => useColorScheme({ defaultScheme: "system" }));

    act(() => os.turn(true));
    await waitFor(() => expect(result.current.scheme).toBe("dark"));

    act(() => result.current.setScheme("light"));
    await waitFor(() => expect(result.current.scheme).toBe("light"));
    act(() => os.turn(false));
    act(() => os.turn(true));
    expect(root).not.toHaveClass("dark");
  });

  it("ignores the system with the light default", () => {
    const os = system(false);
    load();
    renderHook(() => useColorScheme());
    act(() => os.turn(true));
    expect(root).not.toHaveClass("dark");
  });

  it("still switches when storage is blocked", async () => {
    blockStorage();
    system(false);
    load();
    const { result } = renderHook(() => useColorScheme());
    act(() => result.current.setScheme("dark"));
    await waitFor(() => expect(result.current.scheme).toBe("dark"));
  });

  it("keeps a choice over the system when storage is blocked", async () => {
    blockStorage();
    const os = system(false);
    load("system");
    const { result } = renderHook(() => useColorScheme({ defaultScheme: "system" }));
    act(() => result.current.setScheme("light"));
    act(() => os.turn(true));
    await waitFor(() => expect(result.current.scheme).toBe("light"));
    expect(root).not.toHaveClass("dark");
  });

  it("takes a choice made in another tab", async () => {
    system(false);
    load();
    const { result } = renderHook(() => useColorScheme());
    localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, "dark");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: COLOR_SCHEME_STORAGE_KEY, newValue: "dark" }));
    });
    await waitFor(() => expect(result.current.scheme).toBe("dark"));
  });
});

describe("ColorSchemeToggle", () => {
  it("names the scheme it switches to, and every toggle on the page follows", async () => {
    const user = userEvent.setup();
    system(true);
    load();
    render(
      <>
        <ColorSchemeToggle />
        <ColorSchemeToggle />
      </>,
    );
    const [first, second] = screen.getAllByRole("button", { name: "Switch to dark theme" });
    expect(first).not.toHaveAttribute("aria-pressed");

    await user.click(first!);

    await waitFor(() => expect(second).toHaveAccessibleName("Switch to light theme"));
    expect(first).toHaveAccessibleName("Switch to light theme");
    expect(root).toHaveClass("dark");
    expect(localStorage.getItem(COLOR_SCHEME_STORAGE_KEY)).toBe("dark");

    await user.click(second!);
    await waitFor(() => expect(first).toHaveAccessibleName("Switch to dark theme"));
    expect(root).not.toHaveClass("dark");
  });
});
