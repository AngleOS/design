// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SidebarMenuButton, SidebarProvider } from "./sidebar.js";

describe("SidebarMenuButton", () => {
  it("marks an active link the current page, and leaves an active button unmarked", () => {
    render(
      <SidebarProvider>
        <SidebarMenuButton asChild isActive>
          <a href="/library">Library</a>
        </SidebarMenuButton>
        <SidebarMenuButton isActive>Inbox</SidebarMenuButton>
      </SidebarProvider>,
    );

    expect(screen.getByRole("link", { name: "Library" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Inbox" })).not.toHaveAttribute("aria-current");
  });
});
