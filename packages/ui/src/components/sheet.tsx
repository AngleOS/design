"use client";

import { XIcon } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import * as React from "react";
import { useKeyboardEngine } from "../hooks/use-keyboard.js";
import { useOverlayOpen } from "../hooks/use-back-closes.js";
import { useReturnFocus } from "../hooks/use-return-focus.js";
import { cn } from "../lib/utils.js";
import { Button } from "./button.js";

// closeOnBack (on unless false): back (the phone's gesture, iOS Safari's swipe, the browser's button) closes it, the
// top-most one first, instead of leaving the page (useBackCloses).
function Sheet({
  closeOnBack = true,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Root> & { closeOnBack?: boolean }) {
  const open = useOverlayOpen("sheet", closeOnBack, props);
  return <SheetPrimitive.Root data-slot="sheet" {...props} {...open} />;
}

function SheetTrigger({ ...props }: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({ ...props }: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({ ...props }: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        // Matches SheetContent's close (--duration-base, 200 ms) so the backdrop never unmounts before the closing
        // DismissableLayer does.
        "fixed inset-0 z-50 bg-foreground/40 duration-(--duration-base) supports-backdrop-filter:backdrop-blur-xs dark:bg-background/60 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onPointerDownOutside,
  ref,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
}) {
  useKeyboardEngine();
  const returnFocus = useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus });
  const contentRef = React.useRef<HTMLDivElement>(null);
  const startedWhileClosed = React.useRef(false);

  // Radix keeps SheetContent mounted during its close animation; a tap outside that begins while data-state="closed"
  // (such as tapping Open sidebar right after navigating) would otherwise let the exiting DismissableLayer dismiss the
  // freshly reopened sheet when the click bubbles to document.
  React.useEffect(() => {
    const onPointerDown = () => {
      startedWhileClosed.current = contentRef.current?.dataset.state === "closed";
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, []);

  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      contentRef.current = node;
      if (typeof ref === "function") {
        const cleanup = ref(node);
        if (typeof cleanup === "function") {
          return () => {
            contentRef.current = null;
            cleanup();
          };
        }
        return;
      }
      if (ref) ref.current = node;
    },
    [ref],
  );

  // A bottom sheet rests on the keyboard: it rises with it on the compositor (translate, with the keyboard's own
  // duration and curve: keyboard-follow), and its home-indicator padding eases away in the same transition.
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        ref={setRef}
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          "fixed z-50 flex flex-col gap-4 overscroll-contain bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg keyboard-follow animation-duration-(--duration-base) [--tw-ease:var(--ease-spring)] data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:translate-y-[calc(var(--sheet-drag,0px)-var(--keyboard-inset,0px))] data-[side=bottom]:h-auto data-[side=bottom]:max-h-[calc(var(--visible-height,100dvh)*0.85)] data-[side=bottom]:border-t data-[side=bottom]:pb-(--sheet-safe-bottom,var(--safe-bottom)) data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm data-open:animate-in data-[side=bottom]:data-open:slide-in-from-bottom data-[side=left]:data-open:slide-in-from-left data-[side=right]:data-open:slide-in-from-right data-[side=top]:data-open:slide-in-from-top data-closed:animate-out data-[side=bottom]:data-closed:slide-out-to-bottom data-[side=left]:data-closed:slide-out-to-left data-[side=right]:data-closed:slide-out-to-right data-[side=top]:data-closed:slide-out-to-top",
          className,
        )}
        {...props}
        {...returnFocus}
        onPointerDownOutside={(event) => {
          if (startedWhileClosed.current || contentRef.current?.dataset.state === "closed") {
            event.preventDefault();
            return;
          }
          onPointerDownOutside?.(event);
        }}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close data-slot="sheet-close" asChild>
            <Button
              variant="ghost"
              className={cn(
                "absolute top-3 right-3",
                // Under a status bar the page draws beneath (viewport-fit=cover), it couldn't be tapped.
                side !== "bottom" &&
                  "top-[calc(--spacing(3)+var(--safe-top))] right-[calc(--spacing(3)+var(--safe-right))]",
                // Under a desktop window's caption buttons, likewise.
                side === "right" &&
                  "right-[calc(--spacing(3)+var(--safe-right)+var(--caption-buttons,0px))]",
              )}
              size="icon-sm"
            >
              <XIcon />
              <span className="sr-only">Close</span>
            </Button>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-0.5 p-4", className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("font-heading text-base font-medium text-foreground", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
};
