import type * as React from "react";
import { warnDeprecated } from "../lib/deprecated.js";
import { cn } from "../lib/utils.js";
import { type LinkComponent, linkProps, type NavLink } from "./types.js";

export interface FeatureItem {
  id?: string;
  /** Optional icon, drawn at text size beside the title. Use one only where it carries meaning. */
  icon?: React.ReactNode;
  /**
   * @deprecated Not rendered: a small label above the title reads as AI-made (the hub's no-slop skill). For steps,
   * set `ordered` on the grid, which numbers each title. Removed in the next major release.
   */
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description: React.ReactNode;
  /** Optional visual slot (screenshot, diagram, preview). */
  media?: React.ReactNode;
  /** Optional trailing link. */
  link?: NavLink;
}

export interface FeatureGridProps extends React.ComponentProps<"div"> {
  items: readonly FeatureItem[];
  /**
   * @deprecated Items always sit directly on the page: a wall of identical cards reads as AI-made (the hub's no-slop
   * skill). `cards` renders as `plain`. Removed in the next major release.
   */
  variant?: "plain" | "cards";
  /** Column count on wider viewports (defaults to 2). */
  columns?: 2 | 3 | 4;
  /** Use an ordered list (`<ol>`) for sequential steps, and number each title. */
  ordered?: boolean;
  /** Heading element for item titles (defaults to `h3`, assuming placement inside a `<Section>`). */
  headingAs?: "h2" | "h3";
  /** Optional router link component (defaults to `<a>`). */
  linkComponent?: LinkComponent;
}

const gridCols: Record<2 | 3 | 4, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
};

export function FeatureGrid({
  items,
  variant,
  columns = 2,
  ordered = false,
  headingAs: Heading = "h3",
  linkComponent: Link = "a",
  className,
  ...props
}: FeatureGridProps) {
  if (variant === "cards") warnDeprecated('FeatureGrid\'s `variant="cards"` is deprecated and renders as plain.');
  if (items.some((item) => item.eyebrow !== undefined)) {
    warnDeprecated("FeatureGrid's item `eyebrow` is deprecated and no longer rendered.");
  }
  const List = ordered ? "ol" : "ul";

  return (
    <div data-slot="feature-grid" className={className} {...props}>
      <List className={cn("grid gap-6", gridCols[columns])}>
        {items.map((item, index) => {
          const key = item.id ?? (typeof item.title === "string" ? item.title : String(index));
          return (
            <li key={key} data-slot="feature-item" className="flex flex-col gap-1">
              {item.media && <div className="mb-2">{item.media}</div>}
              <Heading className="flex items-baseline gap-2 font-medium text-foreground">
                {ordered && (
                  <span className="text-muted-foreground tabular-nums" aria-hidden="true">
                    {index + 1}.
                  </span>
                )}
                {item.icon && (
                  <span className="shrink-0 self-center text-primary [&_svg]:size-4" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span>{item.title}</span>
              </Heading>
              <p className="text-muted-foreground">{item.description}</p>
              {item.link && (
                <Link
                  {...linkProps(item.link)}
                  className="mt-1 self-start text-sm font-medium text-foreground underline underline-offset-4 hover:text-primary"
                >
                  {item.link.label}
                </Link>
              )}
            </li>
          );
        })}
      </List>
    </div>
  );
}
