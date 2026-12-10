"use client";

import { type ComponentProps, type ReactNode, useState } from "react";
import { useIsPhone } from "../hooks/use-mobile.js";
import { cn } from "../lib/utils.js";
import { SheetDragHandle, useSwipeDown } from "./bottom-sheet.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog.js";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet.js";

type Props = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // The button that opens it, which gets the focus back as it closes.
  trigger?: ReactNode;
  title: string;
  description?: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  // The dialog's width from md up ("sm:max-w-2xl"); a phone's sheet is the screen's width.
  className?: string;
  // On unless false: back closes it rather than leaving the page (Dialog's and Sheet's closeOnBack).
  closeOnBack?: boolean;
} & Pick<ComponentProps<typeof DialogContent>, "onKeyDown" | "onOpenAutoFocus">;

// A dialog, or a sheet from the bottom on a phone, where a centred dialog leaves its buttons out of a thumb's reach
// and a keyboard covers half of it. Intended for an edit, rename or share of a few fields.
export function ResponsiveDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  footer,
  children,
  className,
  closeOnBack,
  onKeyDown,
  onOpenAutoFocus,
}: Props) {
  const phone = useIsPhone();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpen = open ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (open === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  const swipe = useSwipeDown(() => setOpen(false));
  // Radix warns about a dialog without a description unless it is told there is none.
  const described = description ? {} : { "aria-describedby": undefined };
  if (phone) {
    return (
      <Sheet open={isOpen} onOpenChange={setOpen} closeOnBack={closeOnBack}>
        {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
        <SheetContent
          ref={swipe.ref}
          side="bottom"
          onKeyDown={onKeyDown}
          onOpenAutoFocus={onOpenAutoFocus}
          className="gap-0 overflow-hidden rounded-t-2xl"
          {...described}
        >
          <SheetHeader
            className="shrink-0 cursor-grab touch-none pt-2 select-none"
            {...swipe.handlers}
          >
            <SheetDragHandle />
            {/* Clear of the close button: a long name with no break wraps at any character. */}
            <SheetTitle className="pr-8 wrap-anywhere">{title}</SheetTitle>
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4",
              !footer && "pb-4",
            )}
          >
            {children}
          </div>
          {footer && <SheetFooter className="shrink-0 border-t">{footer}</SheetFooter>}
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange} closeOnBack={closeOnBack}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        onKeyDown={onKeyDown}
        onOpenAutoFocus={onOpenAutoFocus}
        className={className}
        {...described}
      >
        <DialogHeader>
          <DialogTitle className="pr-8 wrap-anywhere">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}
