"use client";

import { createContext, type ReactNode, useContext } from "react";
import { cn } from "../lib/utils.js";
import { SidebarContext, SidebarTrigger } from "./sidebar.js";

// An app's layout lets a page's title row hold the phone's sidebar button, so no row holds it alone; its header gives
// way to the button where a page has one (it has data-page-sidebar-trigger). From md a collapsed sidebar's bar may sit
// in the page column's top-left corner, and the row makes room for it (the sidebar-room utility, sized by
// --sidebar-bar-width and --sidebar-bar-height). A desktop app's title bar always holds the button, so there only a
// phone's chat, whose top bar replaces that bar, draws its own.
const InPageTrigger = createContext(false);

/** Wraps an app's pages (PageColumn does) so their title rows hold the sidebar's button. */
export function PageSidebarTriggers({ children }: { children: ReactNode }) {
  return <InPageTrigger value>{children}</InPageTrigger>;
}

// Outside a sidebar, as in a page's own tests, there is no sidebar to open.
export function PageSidebarTrigger({ phones }: { phones?: boolean }) {
  const sidebar = useContext(SidebarContext);
  const inPage = useContext(InPageTrigger);
  if (!sidebar || !(inPage || phones)) return null;
  return (
    <SidebarTrigger
      data-page-sidebar-trigger={inPage || undefined}
      className={cn("shrink-0 max-sm:size-9 md:hidden", !inPage && "sm:hidden")}
    />
  );
}

/** The room a row beside the corner's bar keeps for it, at the widths the bar shows. */
export function sidebarRoom(state: "expanded" | "collapsed", openFromLg: boolean): string {
  if (state === "collapsed") return "md:sidebar-room";
  return openFromLg ? "md:max-lg:sidebar-room" : "";
}

/** The room a page's top row keeps beside the corner's bar; none outside an app's PageSidebarTriggers. */
export function useSidebarRoom(): string {
  const sidebar = useContext(SidebarContext);
  const inPage = useContext(InPageTrigger);
  if (!sidebar || !inPage) return "";
  return sidebarRoom(sidebar.state, sidebar.openFromLg);
}

/** A page's title, or the link back above it, in a row after the sidebar's button. */
export function WithSidebarTrigger({ className, children }: { className?: string; children?: ReactNode }) {
  const room = useSidebarRoom();
  return (
    <div className={cn("flex min-w-0 items-center gap-2", room, className)}>
      <PageSidebarTrigger />
      {children}
    </div>
  );
}
