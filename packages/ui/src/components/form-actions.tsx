import type * as React from "react";
import { cn } from "../lib/utils.js";
import { Wrap } from "./stack.js";
import { Text } from "./text.js";

// A form's buttons, placed one way everywhere: the primary first, then the others, then a status line ("Saved",
// "Saving…") that a screen reader hears as it changes, so it is there, empty, before anything is said. sticky keeps
// them on a phone's screen under a long form, a bar across the page's edges above the home indicator. error is why
// the save failed, which a screen reader hears at once.
export function FormActions({
  status,
  error,
  sticky = false,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  status?: React.ReactNode;
  error?: string;
  sticky?: boolean;
}) {
  return (
    <Wrap
      data-slot="toolbar"
      gap="xs"
      className={cn(
        sticky &&
          "max-sm:-mx-4 max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:border-t max-sm:bg-background max-sm:px-4 max-sm:pt-3 max-sm:pb-[max(--spacing(3),var(--safe-bottom))]",
        className,
      )}
      {...props}
    >
      {children}
      <Text role="status" tone="muted">
        {status}
      </Text>
      {error && (
        <Text role="alert" tone="danger">
          {error}
        </Text>
      )}
    </Wrap>
  );
}
