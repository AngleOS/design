import type { ReactNode } from "react";
import { cn } from "../lib/utils.js";

/** A section's title inside a page: the h2 under the page's h1, its description and the section's own actions. */
export function SectionHeader({
  title,
  description,
  actions,
  id,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Lets a link go to the section, or the section name itself by it (aria-labelledby). */
  id?: string;
}) {
  return (
    <div data-slot="section-header" className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="grid min-w-0 gap-1">
        <h2 id={id} className="font-semibold text-lg">
          {title}
        </h2>
        {description && <p className="text-muted-foreground text-sm">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

/** The small muted title over a group of links or rows, such as a nav's sections. */
export function GroupLabel({
  level = 2,
  id,
  className,
  children,
}: {
  level?: 2 | 3;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <Heading id={id} data-slot="group-label" className={cn("font-medium text-muted-foreground text-xs", className)}>
      {children}
    </Heading>
  );
}
