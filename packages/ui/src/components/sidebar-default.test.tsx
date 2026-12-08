// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Sidebar,
  SidebarCollapseButton,
  SidebarProvider,
  useSidebar,
} from "./sidebar.js";
import { type SidebarDefault, sidebarDefaultFromCookie } from "../lib/sidebar.js";

function State() {
  return <output data-testid="state">{useSidebar().state}</output>;
}

function screenWidth(width: number) {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: query === "(min-width: 1024px)" && width >= 1024,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

function renderSidebar(defaultOpen: SidebarDefault) {
  render(
    <SidebarProvider defaultOpen={defaultOpen}>
      <Sidebar>
        <SidebarCollapseButton />
      </Sidebar>
      <State />
    </SidebarProvider>,
  );
}

const state = () => screen.getByTestId("state").textContent;

beforeEach(() => {
  document.cookie = "sidebar_state=; max-age=0; path=/";
});

afterEach(() => vi.unstubAllGlobals());

describe("the sidebar's state before the user picks one", () => {
  it.each([
    { width: 1023, want: "collapsed" },
    { width: 1024, want: "expanded" },
  ])("is $want at $width px", ({ width, want }) => {
    screenWidth(width);
    renderSidebar(sidebarDefaultFromCookie(undefined));
    expect(state()).toBe(want);
  });

  it("keeps the one the user picked on a tablet", async () => {
    screenWidth(820);
    renderSidebar(sidebarDefaultFromCookie(undefined));
    await userEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(state()).toBe("expanded");
    expect(document.cookie).toContain("sidebar_state=true");
  });

  it.each([
    { cookie: "true", width: 820, want: "expanded" },
    { cookie: "false", width: 1440, want: "collapsed" },
  ])("is $want at $width px once the cookie says $cookie", ({ cookie, width, want }) => {
    screenWidth(width);
    renderSidebar(sidebarDefaultFromCookie(cookie));
    expect(state()).toBe(want);
  });
});

// The server can't know the width, so it renders the default open and CSS collapses it below lg (data-from-lg):
// a tablet's first paint is already collapsed, rather than the sidebar sliding shut as the page hydrates.
describe("the sidebar the server renders", () => {
  const sidebarOf = (defaultOpen: SidebarDefault) => {
    const page = document.createElement("div");
    page.innerHTML = renderToString(
      <SidebarProvider defaultOpen={defaultOpen}>
        <Sidebar />
      </SidebarProvider>,
    );
    return page.querySelector('[data-slot="sidebar"]');
  };

  it("leaves a default the user hasn't picked to CSS below lg", () => {
    expect(sidebarOf(sidebarDefaultFromCookie(undefined))).toHaveAttribute("data-from-lg");
  });

  it.each(["true", "false"])("renders the cookie's %s as it is", (cookie) => {
    expect(sidebarOf(sidebarDefaultFromCookie(cookie))).not.toHaveAttribute("data-from-lg");
  });

  it("drops it once hydrated on a tablet, which is collapsed by then", () => {
    screenWidth(820);
    renderSidebar(sidebarDefaultFromCookie(undefined));
    expect(document.querySelector('[data-slot="sidebar"]')).not.toHaveAttribute("data-from-lg");
  });
});
