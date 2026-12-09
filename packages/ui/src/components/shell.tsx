"use client";

import { type ComponentType, createContext, type ReactNode, useContext } from "react";
import type { LinkComponent } from "../marketing/types.js";

/** A page of an area with its own nav (SectionNav): its URL and its label there. */
export type SectionPage = { href: string; label: string };

/** A titled group of an area's pages, as the nav lists them. */
export type SectionGroup<Page extends SectionPage = SectionPage> = { title: string; pages: Page[] };

/**
 * What an app tells the page shell once, at its root, so no page passes it: the router's link (Next's Link), the
 * brand's mark for the empty states, the current path for SectionNav, a link's pending dot (Next's useLinkStatus,
 * drawn inside the link) and a badge after a section page's label (a plan the page needs). Without it, links are
 * <a>, the empty states draw no mark and SectionNav marks no page current.
 */
export type Shell = {
  linkComponent?: LinkComponent;
  mark?: ComponentType<{ className?: string }>;
  path?: string;
  linkPending?: ComponentType<{ className?: string }>;
  pageBadge?: ComponentType<{ page: SectionPage; className?: string }>;
};

const ShellContext = createContext<Shell>({});

export function ShellProvider({ children, ...shell }: Shell & { children: ReactNode }) {
  return <ShellContext value={shell}>{children}</ShellContext>;
}

export function useShell(): Shell {
  return useContext(ShellContext);
}

/** The app's link, or a component's own linkComponent over it. */
export function useShellLink(own?: LinkComponent): LinkComponent {
  const { linkComponent } = useShell();
  return own ?? linkComponent ?? "a";
}
