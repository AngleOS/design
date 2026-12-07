import { CircleAlert, Info, Lightbulb, TriangleAlert } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/utils.js";

export type CalloutVariant = "note" | "tip" | "warning" | "danger";

export interface CalloutProps extends Omit<React.ComponentProps<"div">, "title"> {
  /** Semantic tone of the callout. */
  variant?: CalloutVariant;
  /** Optional heading rendered above the body. */
  title?: React.ReactNode;
  /** Optional icon overriding the variant default. */
  icon?: React.ReactNode;
}

const variantClasses: Record<CalloutVariant, { box: string; icon: string }> = {
  note: {
    box: "border-border bg-muted/50 text-foreground",
    icon: "text-muted-foreground",
  },
  tip: {
    box: "border-primary/40 bg-primary/5 text-foreground",
    icon: "text-primary",
  },
  warning: {
    box: "border-foreground/30 bg-muted text-foreground",
    icon: "text-foreground",
  },
  danger: {
    box: "border-destructive/40 bg-destructive/10 text-foreground",
    icon: "text-destructive",
  },
};

function DefaultIcon({ variant }: { variant: CalloutVariant }) {
  switch (variant) {
    case "tip":
      return <Lightbulb className="size-4" aria-hidden="true" />;
    case "warning":
      return <TriangleAlert className="size-4" aria-hidden="true" />;
    case "danger":
      return <CircleAlert className="size-4" aria-hidden="true" />;
    default:
      return <Info className="size-4" aria-hidden="true" />;
  }
}

export function Callout({
  variant = "note",
  title,
  icon,
  className,
  children,
  ...props
}: CalloutProps) {
  const styles = variantClasses[variant];
  return (
    <div
      role="note"
      data-slot="callout"
      data-variant={variant}
      className={cn("my-4 flex gap-3 rounded-xl border p-4 text-sm leading-relaxed", styles.box, className)}
      {...props}
    >
      <div className={cn("mt-0.5 shrink-0 [&_svg]:size-4", styles.icon)} aria-hidden="true">
        {icon ?? <DefaultIcon variant={variant} />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title && <p className="font-semibold text-foreground">{title}</p>}
        <div className="text-foreground [&>p]:m-0">{children}</div>
      </div>
    </div>
  );
}
