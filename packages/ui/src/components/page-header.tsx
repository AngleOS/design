"use client";

import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/utils.js";
import type { LinkComponent } from "../marketing/types.js";
import { Button } from "./button.js";
import { WithSidebarTrigger } from "./page-sidebar-trigger.js";
import { useShellLink } from "./shell.js";

/** The way up from a page: its parent's URL and h1. */
export type Back = { href: string; label: string };

/**
 * The way up from a page: always a link to its URL's parent, never the browser's history, so it leads the same place
 * from a shared link. label is the parent page's h1. The link is the ShellProvider's unless linkComponent is given.
 */
export function BackLink({
  href,
  label,
  variant = "text",
  linkComponent,
  haptics,
  className,
}: Back & {
  variant?: "text" | "icon";
  linkComponent?: LinkComponent;
  haptics?: boolean;
  className?: string;
}) {
  const Link = useShellLink(linkComponent);
  if (variant === "icon") {
    return (
      <Button asChild variant="ghost" size="icon" haptics={haptics} className={className}>
        <Link href={href} data-slot="back-link">
          <ArrowLeft aria-hidden />
          <span className="sr-only">Back to {label}</span>
        </Link>
      </Button>
    );
  }
  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      haptics={haptics}
      className={cn(
        "min-w-0 text-muted-foreground md:-ml-2.5 in-[[class~='md:sidebar-room']]:md:ml-0 in-[[class~='md:max-lg:sidebar-room']]:md:max-lg:ml-0",
        className,
      )}
    >
      <Link href={href} data-slot="back-link">
        <ArrowLeft aria-hidden />
        {/* The space outside the span: some name computations trim a hidden element's own. */}
        <span className="sr-only">Back to</span> {label}
      </Link>
    </Button>
  );
}

/**
 * A page's title row. The first row holds the sidebar's button and the way up, the link back or the area the page is
 * in (area), at the top left at every width and stuck there on phones; the title, its meta and the page's actions
 * wrap below it. A page without either puts the sidebar's button beside its title. compact is one row for a
 * full-height tool. The h1 can take focus (tabIndex -1), for an app to move focus to it after a client navigation.
 */
export function PageHeader({
  title,
  area,
  description,
  back,
  meta,
  actions,
  menu,
  size = "default",
}: {
  title: string;
  /** The area the page is in, as the way up on a page without back. */
  area?: string;
  description?: ReactNode;
  back?: Back;
  meta?: ReactNode;
  /** One primary action, and at most one secondary. */
  actions?: ReactNode;
  /** Everything else, Delete last. */
  menu?: ReactNode;
  size?: "default" | "compact";
}) {
  const tools = (actions || menu) && (
    <div data-slot="page-actions" className="ml-auto flex shrink-0 items-center gap-2">
      {actions}
      {menu}
    </div>
  );
  if (size === "compact") {
    return (
      <header data-slot="page-header" data-size="compact">
        <WithSidebarTrigger>
          {back && <BackLink {...back} variant="icon" />}
          <Title text={title} className="truncate text-lg" />
          {meta}
          {tools}
        </WithSidebarTrigger>
      </header>
    );
  }
  const way = back ? (
    <BackLink {...back} />
  ) : (
    area && (
      <p data-slot="page-area" className="truncate text-muted-foreground text-sm">
        {area}
      </p>
    )
  );
  const heading = (
    <>
      <Title text={title} className="text-2xl" />
      {meta}
    </>
  );
  return (
    <header data-slot="page-header" data-size="default" className="grid gap-2">
      {way && (
        // Only a BackLink sticks on phones; an area's name scrolls with AreaHeader so it never collides with
        // SectionNav sticking flush to top-0 right beneath it. It covers PageColumn's 16 px gutters and the safe area.
        <WithSidebarTrigger
          className={cn(
            back &&
              "max-sm:-mx-4 max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:mt-[calc(-1*(var(--safe-top)+var(--standalone-top)))] max-sm:bg-background max-sm:px-4 max-sm:pt-[calc(var(--safe-top)+var(--standalone-top))]",
          )}
        >
          {way}
        </WithSidebarTrigger>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {way ? (
          // As tall as a control, so a title sits at one height with or without actions beside or below it.
          <div className="flex min-h-(--control) min-w-0 flex-wrap items-center gap-2">{heading}</div>
        ) : (
          <WithSidebarTrigger className="flex-wrap">{heading}</WithSidebarTrigger>
        )}
        {tools}
      </div>
      {description && <p className="text-muted-foreground">{description}</p>}
    </header>
  );
}

function Title({ text, className }: { text: string; className: string }) {
  return (
    <h1 tabIndex={-1} className={cn("wrap-anywhere min-w-0 font-semibold tracking-tight outline-none", className)}>
      {text}
    </h1>
  );
}
