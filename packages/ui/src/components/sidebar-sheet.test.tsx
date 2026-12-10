// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Sidebar, SidebarProvider, SidebarTrigger, useSidebar } from "./sidebar.js";

beforeEach(() => vi.stubGlobal("innerWidth", 390));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// A link in the sheet that goes to another page, whose h1 RouteFocus focuses once the route has changed.
function GoToChat() {
  const { setOpenMobile } = useSidebar();
  return (
    <button
      type="button"
      onClick={() => {
        setOpenMobile(false);
        setTimeout(() => document.querySelector("h1")?.focus());
      }}
    >
      A chat
    </button>
  );
}

function renderSidebar() {
  render(
    <SidebarProvider>
      <Sidebar>
        <GoToChat />
      </Sidebar>
      <SidebarTrigger />
      <h1 tabIndex={-1}>A chat</h1>
    </SidebarProvider>,
  );
}

describe("the sidebar on a phone", () => {
  it.each([
    ["Escape", () => userEvent.keyboard("{Escape}")],
    ["its Close button", () => userEvent.click(screen.getByRole("button", { name: "Close" }))],
  ])("gives focus back to the button that opened it when %s closes it", async (_, close) => {
    renderSidebar();
    const trigger = await screen.findByRole("button", { name: "Open sidebar" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(trigger);
    expect(await screen.findByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    await close();

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Open sidebar" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Open sidebar" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("leaves focus where a link in it put it", async () => {
    renderSidebar();

    await userEvent.click(await screen.findByRole("button", { name: "Open sidebar" }));
    await userEvent.click(await screen.findByRole("button", { name: "A chat" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "A chat" })).toHaveFocus();
  });

  it("gives no focus back to a text field it was opened from without the button", async () => {
    render(
      <SidebarProvider>
        <Sidebar>
          <a href="/c/1">A chat</a>
        </Sidebar>
        <OpenBySwipe />
        <textarea aria-label="Message" />
      </SidebarProvider>,
    );
    const composer = screen.getByRole("textbox", { name: "Message" });
    composer.focus();

    await userEvent.click(screen.getByTestId("swipe"));
    expect(await screen.findByRole("dialog", { name: "Menu" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(composer).not.toHaveFocus();
  });

  it("keeps the backdrop mounted for the full sheet close duration so reopening mid-close isn't dismissed", async () => {
    renderSidebar();
    const trigger = await screen.findByRole("button", { name: "Open sidebar" });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Menu" });
    const overlay = document.querySelector('[data-slot="sheet-overlay"]');
    expect(overlay).toHaveClass("duration-(--duration-base)");
    // The sheet's own transition is the keyboard's (keyboard-follow); its open and close animation is --duration-base.
    expect(dialog).toHaveClass("animation-duration-(--duration-base)");
  });

  it("stays open when the trigger is tapped while the closing animation is still running", async () => {
    const realGetComputedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = realGetComputedStyle(el, pseudo);
      if (el instanceof Element && el.getAttribute("role") === "dialog") {
        return new Proxy(style, {
          get(target, prop) {
            if (prop === "animationName") {
              return el.getAttribute("data-state") === "closed" ? "slide-out" : "slide-in";
            }
            const value = Reflect.get(target, prop, target);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
      }
      return style;
    });

    renderSidebar();
    const trigger = await screen.findByRole("button", { name: "Open sidebar" });
    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Menu" });
    expect(dialog).toHaveAttribute("data-state", "open");

    await userEvent.click(screen.getByRole("button", { name: "A chat" }));
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute("data-state", "closed");

    // Tapping Open sidebar before the close animation finishes must reopen the sheet, not have the exiting
    // DismissableLayer immediately dismiss the freshly opened one. Wait a tick so DismissableLayer's deferred
    // document pointerdown listener is armed, then send a real primary-button PointerEvent + click sequence.
    await new Promise((resolve) => setTimeout(resolve, 10));
    fireEvent(trigger, new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    fireEvent.click(trigger, { button: 0 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(screen.getByRole("dialog", { name: "Menu" })).toHaveAttribute("data-state", "open");
  });
});

// An edge swipe opens the sheet without the button, from wherever focus was: here the composer.
function OpenBySwipe() {
  const { setOpenMobile } = useSidebar();
  return (
    <div
      data-testid="swipe"
      onPointerDown={(event) => {
        event.preventDefault();
        setOpenMobile(true);
      }}
    />
  );
}
