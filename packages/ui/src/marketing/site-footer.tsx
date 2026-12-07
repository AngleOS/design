import type * as React from "react";
import { cn } from "../lib/utils.js";
import { type ContainerWidth, containerWidthClass, type LinkComponent, linkProps, type NavLink } from "./types.js";

export interface FooterColumn {
  title: string;
  links: readonly NavLink[];
}

export interface SiteFooterProps extends React.ComponentProps<"footer"> {
  /** Link groups arranged in responsive columns. */
  columns: readonly FooterColumn[];
  /** Optional brand mark rendered alongside the columns. */
  brand?: React.ReactNode;
  /** Optional short line below `brand`. */
  tagline?: React.ReactNode;
  /** Optional bottom row (copyright, legal links, status). */
  bottom?: React.ReactNode;
  /** Accessible label for the footer `<nav>`. */
  navLabel?: string;
  /** Heading element used for column titles. */
  headingAs?: "h2" | "h3" | "p";
  /** Maximum inner width. */
  maxWidth?: ContainerWidth;
  /** Optional router link component (defaults to `<a>`). */
  linkComponent?: LinkComponent;
}

const columnGridClass = (count: number) => {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-2";
  if (count === 3) return "grid-cols-2 sm:grid-cols-3";
  return "grid-cols-2 sm:grid-cols-4";
};

export function SiteFooter({
  columns,
  brand,
  tagline,
  bottom,
  navLabel = "Footer",
  headingAs: Heading = "h2",
  maxWidth = "5xl",
  linkComponent: Link = "a",
  className,
  ...props
}: SiteFooterProps) {
  return (
    <footer data-slot="site-footer" className={cn("mt-auto w-full border-t border-border bg-background", className)} {...props}>
      <div className={cn("mx-auto flex w-full flex-col gap-8 px-4 py-10 text-sm", containerWidthClass[maxWidth])}>
        <div className={cn("flex flex-col gap-8", brand && "lg:flex-row lg:justify-between")}>
          {brand && (
            <div data-slot="site-footer-brand" className="flex max-w-xs flex-col gap-3">
              <div>{brand}</div>
              {tagline && <p className="text-muted-foreground">{tagline}</p>}
            </div>
          )}
          <nav
            data-slot="site-footer-nav"
            aria-label={navLabel}
            className={cn("grid flex-1 gap-8", columnGridClass(columns.length))}
          >
            {columns.map(({ title, links }) => (
              <div key={title}>
                <Heading className="font-medium text-foreground">{title}</Heading>
                <ul className="mt-3 flex flex-col gap-2 text-muted-foreground">
                  {links.map((link) => (
                    <li key={link.href}>
                      <Link
                        {...linkProps(link)}
                        className="rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        {bottom && (
          <div
            data-slot="site-footer-bottom"
            className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground"
          >
            {bottom}
          </div>
        )}
      </div>
    </footer>
  );
}
