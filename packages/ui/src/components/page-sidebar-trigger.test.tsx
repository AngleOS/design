// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SidebarDefault } from "../lib/sidebar.js";
import { PageSidebarTrigger, PageSidebarTriggers, WithSidebarTrigger } from "./page-sidebar-trigger.js";
import { SidebarProvider, useSidebar } from "./sidebar.js";

function SidebarState() {
  return <output>{useSidebar().state}</output>;
}

function inTheApp(page: ReactNode, defaultOpen?: SidebarDefault) {
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <SidebarState />
      <PageSidebarTriggers>{page}</PageSidebarTriggers>
    </SidebarProvider>
  );
}

function wideViewport() {
  const matchMedia = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const list = matchMedia(query);
    if (query === "(min-width: 1024px)") Object.defineProperty(list, "matches", { value: true });
    return list;
  });
}

const trigger = () => screen.queryByRole("button", { name: /^(open|close) sidebar$/i });

describe("PageSidebarTrigger", () => {
  it("puts the sidebar's button in a page's title row, marked for the app's header to give way", async () => {
    render(
      inTheApp(
        <WithSidebarTrigger>
          <h1>Files</h1>
        </WithSidebarTrigger>,
      ),
    );

    const button = trigger();
    expect(button).toHaveAttribute("data-page-sidebar-trigger");
    expect(button?.parentElement).toContainElement(screen.getByRole("heading", { name: "Files" }));
    expect(button).not.toHaveClass("sm:hidden");
    await userEvent.click(button as HTMLElement);
    expect(screen.getByRole("status")).toHaveTextContent("collapsed");
  });

  it("draws nothing where a title bar holds the button, as in a desktop app", () => {
    render(
      <SidebarProvider>
        <WithSidebarTrigger>
          <h1>Files</h1>
        </WithSidebarTrigger>
      </SidebarProvider>,
    );

    expect(trigger()).not.toBeInTheDocument();
  });

  it("leaves a phone's chat its own button there, unmarked, since its top bar replaces the title bar", () => {
    render(
      <SidebarProvider>
        <PageSidebarTrigger phones />
      </SidebarProvider>,
    );

    expect(trigger()).toHaveClass("sm:hidden");
    expect(trigger()).not.toHaveAttribute("data-page-sidebar-trigger");
  });

  it("draws nothing outside the app's sidebar", () => {
    render(
      <PageSidebarTriggers>
        <PageSidebarTrigger phones />
      </PageSidebarTriggers>,
    );

    expect(trigger()).not.toBeInTheDocument();
  });

  it("makes room in the title row for the collapsed sidebar's bar in the corner, only while it shows", () => {
    const row = (defaultOpen?: SidebarDefault) => {
      const { unmount } = render(
        inTheApp(
          <WithSidebarTrigger>
            <h1>Files</h1>
          </WithSidebarTrigger>,
          defaultOpen,
        ),
      );
      const classes = screen.getByRole("heading", { name: "Files" }).parentElement?.className;
      unmount();
      return classes;
    };

    expect(row(false)).toContain("md:sidebar-room");
    wideViewport();
    expect(row("from-lg")).toContain("md:max-lg:sidebar-room");
    expect(row(true)).not.toContain("sidebar-room");
    vi.restoreAllMocks();
  });
});
