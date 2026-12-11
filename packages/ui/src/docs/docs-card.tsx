import { ArrowUpRight } from "lucide-react";
import type * as React from "react";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import type { LinkComponent } from "../marketing/types.js";

export interface DocsCardProps extends Omit<React.ComponentProps<"a">, "title"> {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  href: string;
  external?: boolean;
  linkComponent?: LinkComponent;
}

export function DocsCard({
  title,
  description,
  icon,
  href,
  external = false,
  linkComponent: Link = "a",
  className,
  ...props
}: DocsCardProps) {
  return (
    <Link
      data-slot="docs-card"
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        pressRow,
        "group flex h-full flex-col gap-2 rounded-xl border border-border bg-card p-5 text-card-foreground outline-none transition-colors hover:border-foreground/30 hover:bg-muted/40 press:border-foreground/30 press:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
      {...props}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon && (
            <span className="text-primary [&_svg]:size-4" aria-hidden="true">
              {icon}
            </span>
          )}
          <span className="font-medium text-card-foreground">{title}</span>
        </div>
        {external && (
          <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
        )}
      </div>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </Link>
  );
}

export interface DocsCardGridProps extends React.ComponentProps<"div"> {
  columns?: 2 | 3;
}

export function DocsCardGrid({ columns = 2, className, ...props }: DocsCardGridProps) {
  return (
    <div
      data-slot="docs-card-grid"
      className={cn("my-4 grid gap-4", columns === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2", className)}
      {...props}
    />
  );
}
