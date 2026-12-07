import type * as React from "react";
import { cn } from "../lib/utils.js";
import { type ContainerWidth, containerWidthClass, type LinkComponent, linkProps, type NavLink } from "./types.js";

export interface SiteHeaderProps extends React.ComponentProps<"header"> {
  /** Brand mark or lockup rendered on the start edge (slot; never hardcoded to a brand). */
  brand: React.ReactNode;
  /** Destination for the brand link; pass `null` if `brand` already renders its own link. */
  brandHref?: string | null;
  /** Optional accessible label for the brand link when `brand` is a decorative icon without its own text/label. */
  brandLabel?: string;
  /** Primary navigation links. */
  links?: readonly NavLink[];
  /** Accessible label for the primary `<nav>`. */
  navLabel?: string;
  /** Optional trailing controls (CTA button, sign-in link, theme toggle). */
  actions?: React.ReactNode;
  /** Stick to the top of the viewport with a translucent backdrop. */
  sticky?: boolean;
  /** Show a bottom border separating the header from page content. */
  bordered?: boolean;
  /** Maximum inner width of the header row. */
  maxWidth?: ContainerWidth;
  /** Optional router link component (defaults to `<a>`). */
  linkComponent?: LinkComponent;
}

const focusRing =
  "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function SiteHeader({
  brand,
  brandHref = "/",
  brandLabel,
  links = [],
  navLabel = "Main",
  actions,
  sticky = false,
  bordered = false,
  maxWidth = "5xl",
  linkComponent: Link = "a",
  className,
  ...props
}: SiteHeaderProps) {
  return (
    <header
      data-slot="site-header"
      className={cn(
        "w-full",
        sticky && "sticky top-0 z-40 bg-background/85 backdrop-blur-md",
        (sticky || bordered) && "border-b border-border",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "mx-auto flex w-full flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-4",
          containerWidthClass[maxWidth],
        )}
      >
        <div data-slot="site-header-brand" className="flex shrink-0 items-center">
          {brandHref === null ? (
            brand
          ) : (
            <Link href={brandHref} aria-label={brandLabel} className={cn("inline-flex items-center", focusRing)}>
              {brand}
            </Link>
          )}
        </div>
        {links.length > 0 && (
          <nav
            data-slot="site-header-nav"
            aria-label={navLabel}
            className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground"
          >
            {links.map((link) => (
              <Link
                key={link.href}
                {...linkProps(link)}
                className={cn(
                  "transition-colors hover:text-foreground",
                  link.current && "font-medium text-foreground",
                  focusRing,
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        )}
        {actions && (
          <div data-slot="site-header-actions" className="flex items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
