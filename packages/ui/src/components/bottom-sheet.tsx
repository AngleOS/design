"use client";

import { ChevronLeft } from "lucide-react";
import {
  type ComponentProps,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from "react";
import { useHaptics } from "../hooks/use-haptics.js";
import { type SheetDetent, useSheetDrag } from "../hooks/use-sheet-drag.js";
import { pressHasHaptic, pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { Button } from "./button.js";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet.js";

// A drag down the handle at least this far — or a quick downward flick — closes the sheet; a shorter one springs back.
export const swipeCloseDistancePx = 80;
const swipeFlickDistancePx = 24;
const swipeFlickVelocityPxPerMs = 0.5;

export function SheetDragHandle() {
  return (
    <div
      aria-hidden
      data-sheet-handle=""
      className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-muted-foreground/30"
    />
  );
}

// BottomSheet is what a phone shows instead of a popover or menu: it rises from the bottom edge, so nothing clips at
// 375 px, keeps focus inside while open and hands it back to its trigger, and closes with a swipe down, a tap outside,
// its close button or Escape. It moves as a native sheet does (useSheetDrag): it follows a drag down its header, or down
// its body once the body is scrolled to the top (bodyDrag={false} keeps the body to scrolling), stretches with
// resistance past its top, and on release snaps to where its speed would carry it. detents lets it rest at
// more than its content's height: ["medium", "large"] opens at half the screen and drags up to 85% of it; the first
// listed (or defaultDetent) is where it opens. trigger is the button that opens it, which gets focus back as it closes.
// A sheet a gesture opens has none: focus stays where its action put it (an edit box, a dialog) rather than going
// back to what had it before, which on a phone may be a composer, raising the keyboard. onOpenAutoFocus, as Radix's,
// lets a sheet whose first control is a text field focus something else, keeping the keyboard down.
export function BottomSheet({
  trigger,
  open,
  onOpenChange,
  title,
  description,
  onOpenAutoFocus,
  onCloseAutoFocus,
  bodyClassName,
  detents = fitOnly,
  defaultDetent,
  onDetentChange,
  bodyDrag = true,
  haptics,
  closeOnBack,
  children,
}: {
  trigger?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  bodyClassName?: string;
  detents?: readonly SheetDetent[];
  defaultDetent?: SheetDetent;
  onDetentChange?: (detent: SheetDetent) => void;
  bodyDrag?: boolean;
  /** Selection haptic on detent changes and snaps (Android); on by default, off with `false` or `level="off"`. */
  haptics?: boolean;
  // On unless false: back closes it rather than leaving the page (Sheet's closeOnBack).
  closeOnBack?: boolean;
  children: ReactNode;
}) {
  const sheet = useSheetDrag({
    detents: detents.length > 0 ? detents : fitOnly,
    defaultDetent,
    onDetentChange,
    bodyDrag,
    haptics,
    close: () => onOpenChange(false),
  });
  return (
    <Sheet open={open} onOpenChange={onOpenChange} closeOnBack={closeOnBack}>
      {trigger && <SheetTrigger asChild>{trigger}</SheetTrigger>}
      <SheetContent
        ref={sheet.ref}
        side="bottom"
        onOpenAutoFocus={onOpenAutoFocus}
        onCloseAutoFocus={
          onCloseAutoFocus ?? (trigger ? undefined : (event) => event.preventDefault())
        }
        // Radix warns about a dialog without a description unless it is told there is none.
        {...(description ? {} : { "aria-describedby": undefined })}
        // Focus rests on the sheet itself when no control inside takes it; the sheet is no control, so it has no ring.
        // Below it, its own colour fills the gap a drag past its top opens. The drag is --sheet-drag, which SheetContent
        // adds to its lift above the keyboard.
        className="gap-0 rounded-t-2xl outline-none after:pointer-events-none after:absolute after:inset-x-0 after:top-[calc(100%-1px)] after:h-dvh after:bg-popover"
      >
        <SheetHeader
          className="shrink-0 cursor-grab touch-none pt-2 select-none"
          {...sheet.header}
        >
          <SheetDragHandle />
          {/* A long name or address with no break, an email say, wraps rather than running under the close button. */}
          <SheetTitle className="pr-10 wrap-anywhere">{title}</SheetTitle>
          {description && (
            <SheetDescription className="wrap-anywhere">{description}</SheetDescription>
          )}
        </SheetHeader>
        <div
          ref={sheet.bodyRef}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4",
            bodyClassName,
          )}
        >
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// A row of a bottom sheet: an icon and a label, tall enough for a thumb. A press lights it rather than shrinking it,
// as for any row (pressRow, src/lib/press.ts).
export function BottomSheetRow({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="ghost"
      className={cn(
        pressRow,
        "h-11 justify-start gap-3 px-3 font-normal press:scale-100 press:bg-muted [&_svg]:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

// The row that goes back from a sheet's sub-view, as a submenu, to the rows that opened it.
export function BottomSheetBackRow({ onClick }: { onClick: () => void }) {
  return (
    <BottomSheetRow data-row="back" onClick={onClick}>
      <ChevronLeft aria-hidden />
      Back
    </BottomSheetRow>
  );
}

// A sheet whose rows change in place, opening a sub-view or going back from one, takes the focused row away with them,
// and focus would drop to the sheet itself. focusRow names the row, by its data-row, that takes it once the new rows
// render: a sub-view's Back, or going back, the row that opened it.
export function useRowFocus() {
  const rows = useRef<HTMLDivElement>(null);
  const next = useRef<string | null>(null);
  useLayoutEffect(() => {
    const key = next.current;
    if (key === null) return;
    next.current = null;
    const all = rows.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [];
    [...all].find((row) => row.dataset.row === key)?.focus();
  });
  return {
    rows,
    focusRow: (key: string) => {
      next.current = key;
    },
  };
}

const fitOnly: readonly SheetDetent[] = ["fit"];

// useSwipeDown closes a sheet with a drag down one element, a handle, and springs it back otherwise; BottomSheet itself
// moves with useSheetDrag. The sheet follows the finger directly (zero React re-renders per frame) without the
// keyboard's transition lagging behind it: the drag is --sheet-drag, which SheetContent adds to the lift above the
// keyboard, so dragging a sheet that rests on the keyboard starts from where it is.
export function useSwipeDown(close: () => void, options?: { haptics?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; startAt: number } | null>(null);
  const { level, play } = useHaptics();
  const reset = () => {
    drag.current = null;
    const el = ref.current;
    if (!el) return;
    el.style.removeProperty("--sheet-drag");
    el.style.transition = "";
  };
  const handlers = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      drag.current = { startY: event.clientY, startAt: event.timeStamp };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (!drag.current || !ref.current) return;
      const dy = Math.max(0, event.clientY - drag.current.startY);
      ref.current.style.transition = "none";
      if (dy > 0) ref.current.style.setProperty("--sheet-drag", `${dy}px`);
      else ref.current.style.removeProperty("--sheet-drag");
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (!drag.current) return;
      const dy = event.clientY - drag.current.startY;
      const dt = event.timeStamp - drag.current.startAt;
      // Require at least one animation frame (16ms) so a synthetic zero-duration drag doesn't report infinite velocity.
      const flicked =
        dt >= 16 && dy >= swipeFlickDistancePx && dy / dt >= swipeFlickVelocityPxPerMs;
      const closing = dy >= swipeCloseDistancePx || flicked;
      reset();
      if ((closing || dy >= 8) && pressHasHaptic("selection", level, options?.haptics)) {
        play("selection");
      }
      if (closing) close();
    },
    onPointerCancel() {
      reset();
    },
  };
  return { ref, handlers };
}
