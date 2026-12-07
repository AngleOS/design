import type * as React from "react";
import { cn } from "../lib/utils.js";
import { type LinkComponent, linkProps, type NavLink } from "./types.js";

export interface FeatureItem {
  id?: string;
  /** Optional icon rendered alongside or above the feature title. */
  icon?: React.ReactNode;
  /** Optional small label above the title (e.g. a step number). */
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
  /** `plain` lays out icon + copy directly on the page; `cards` wraps each item in a bordered card surface. */
  variant?: "plain" | "cards";
  /** Column count on wider viewports. */
  columns?: 2 | 3 | 4;
  /** Use an ordered list (`<ol>`) for sequential steps. */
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
  variant = "plain",
  columns,
  ordered = false,
  headingAs: Heading = "h3",
  linkComponent: Link = "a",
  className,
  ...props
}: FeatureGridProps) {
  const cols = columns ?? (variant === "cards" ? 3 : 2);
  const List = ordered ? "ol" : "ul";

  return (
    <div data-slot="feature-grid" data-variant={variant} className={className} {...props}>
      <List className={cn("grid", variant === "cards" ? "gap-4" : "gap-6", gridCols[cols])}>
        {items.map((item, index) => {
          const key = item.id ?? (typeof item.title === "string" ? item.title : String(index));
          if (variant === "cards") {
            return (
              <li key={key}>
                <div
                  data-slot="feature-card"
                  className="flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-5 text-card-foreground"
                >
                  {item.media && <div className="mb-1">{item.media}</div>}
                  {item.icon && (
                    <div className="text-primary [&_svg]:size-5" aria-hidden="true">
                      {item.icon}
                    </div>
                  )}
                  <div className="flex flex-col gap-1.5">
                    {item.eyebrow && (
                      <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                        {item.eyebrow}
                      </p>
                    )}
                    <Heading className="text-base font-medium leading-snug text-card-foreground">
                      {item.title}
                    </Heading>
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                  </div>
                  {item.link && (
                    <Link
                      {...linkProps(item.link)}
                      className="mt-auto self-start pt-1 text-sm font-medium text-foreground underline underline-offset-4 hover:text-primary"
                    >
                      {item.link.label}
                    </Link>
                  )}
                </div>
              </li>
            );
          }

          return (
            <li key={key} data-slot="feature-item" className="flex flex-col gap-2">
              {item.media && <div className="mb-2">{item.media}</div>}
              <div className="flex gap-4">
                {item.icon && (
                  <div className="mt-1 shrink-0 text-primary [&_svg]:size-5" aria-hidden="true">
                    {item.icon}
                  </div>
                )}
                <div className="flex flex-col gap-1">
                  {item.eyebrow && (
                    <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                      {item.eyebrow}
                    </p>
                  )}
                  <Heading className="font-medium text-foreground">{item.title}</Heading>
                  <p className="text-muted-foreground">{item.description}</p>
                  {item.link && (
                    <Link
                      {...linkProps(item.link)}
                      className="mt-1 self-start text-sm font-medium text-foreground underline underline-offset-4 hover:text-primary"
                    >
                      {item.link.label}
                    </Link>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </List>
    </div>
  );
}
