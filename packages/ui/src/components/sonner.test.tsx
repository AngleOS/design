// @vitest-environment jsdom
import { act, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";
import { Toaster } from "./sonner.js";

const desktop = { width: window.innerWidth, height: window.innerHeight };

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
  window.innerWidth = desktop.width;
  window.innerHeight = desktop.height;
});

async function shownAt(width: number, height: number): Promise<HTMLElement> {
  window.innerWidth = width;
  window.innerHeight = height;
  render(<Toaster />);
  act(() => {
    toast.error("Allow microphone access to dictate.");
  });
  const shown = (await screen.findByText("Allow microphone access to dictate.")).closest("li");
  if (!shown) throw new Error("not a toast");
  return shown;
}

describe("Toaster", () => {
  // angle-ai#4899: at the bottom it covered the composer and Save.
  it.each([
    ["upright", 390, 844],
    ["on its side", 844, 390],
  ])("shows toasts below the top bar and the safe area on a phone %s", async (_, width, height) => {
    const shown = await shownAt(width, height);

    expect(shown).toHaveAttribute("data-y-position", "top");
    expect(shown.parentElement?.style.getPropertyValue("--mobile-offset-top")).toBe(
      "calc(var(--safe-top) + 4rem)",
    );
    expect(shown.parentElement?.style.getPropertyValue("--offset-top")).toBe(
      "calc(var(--safe-top) + 4rem)",
    );
  });

  it("shows them at the bottom right where the page is wider", async () => {
    const shown = await shownAt(1280, 800);

    expect(shown).toHaveAttribute("data-y-position", "bottom");
    expect(shown).toHaveAttribute("data-x-position", "right");
  });

  it("follows the .dark class on <html>, as the themes do", async () => {
    window.innerWidth = 1280;
    window.innerHeight = 800;
    render(<Toaster />);
    const toaster = () => document.querySelector("[data-sonner-toaster]");
    act(() => {
      toast("Saved");
    });
    await screen.findByText("Saved");
    expect(toaster()).toHaveAttribute("data-sonner-theme", "light");

    document.documentElement.classList.add("dark");
    try {
      await waitFor(() => expect(toaster()).toHaveAttribute("data-sonner-theme", "dark"));
    } finally {
      document.documentElement.classList.remove("dark");
    }
  });
});
