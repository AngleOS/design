import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/utils.js";
import { Button } from "./button.js";

const alertVariants = cva(
  "grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border p-3 text-left text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-2 [&>svg]:size-4 [&>svg]:translate-y-0.5",
  {
    variants: {
      variant: {
        destructive: "border-destructive/50 [&>svg]:text-destructive",
        caution: "border-caution/50 [&>svg]:text-caution",
        info: "[&>svg]:text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

// Banners shown above every page of an area pass role="status": an alert re-announces on every navigation.
function Alert({
  className,
  variant,
  role = "alert",
  onDismiss,
  children,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof alertVariants> & {
    onDismiss?: () => void;
  }) {
  return (
    <div
      data-slot="alert"
      data-variant={variant ?? "info"}
      role={role}
      className={cn(
        alertVariants({ variant }),
        onDismiss && "grid-cols-[0_1fr_auto] has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr_auto]",
        className,
      )}
      {...props}
    >
      {children}
      {onDismiss && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="col-start-3 row-span-2 row-start-1 -my-1 -mr-1 ml-1 justify-self-end text-muted-foreground hover:text-foreground"
        >
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("col-start-2 font-medium", className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 grid justify-items-start gap-2 [&_a]:underline [&_a]:underline-offset-4",
        className,
      )}
      {...props}
    />
  );
}

export { Alert, AlertDescription, AlertTitle, alertVariants };
