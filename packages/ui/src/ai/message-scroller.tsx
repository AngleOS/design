"use client";

import {
  MessageScroller as MessageScrollerPrimitive,
  useMessageScroller,
  useMessageScrollerScrollable,
  useMessageScrollerVisibility,
} from "@shadcn/react/message-scroller";
import { ArrowDown } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "../components/button.js";
import { cn } from "../lib/utils.js";

export { useMessageScroller, useMessageScrollerScrollable, useMessageScrollerVisibility };

/**
 * Holds a conversation's scroll: it follows a reply as it streams, stops following when the reader scrolls up, and
 * opens a long conversation at its end (defaultScrollPosition) or at the last scrollAnchor item.
 */
export function MessageScrollerProvider(
  props: ComponentProps<typeof MessageScrollerPrimitive.Provider>,
) {
  return <MessageScrollerPrimitive.Provider {...props} />;
}

/**
 * The frame: it fills its parent, and holds the viewport and the scroll button. Fades the top and bottom edges while
 * more is scrollable in that direction (fadeEdges, on by default), painted outside the viewport from the primitive's
 * DOM data-scrollable attribute so streaming never runs a scroll-driven animation mask or extra React commits.
 */
export function MessageScroller({
  className,
  fadeEdges = true,
  ...props
}: ComponentProps<typeof MessageScrollerPrimitive.Root> & { fadeEdges?: boolean }) {
  return (
    <MessageScrollerPrimitive.Root
      data-slot="message-scroller"
      data-fade-edges={fadeEdges ? "" : undefined}
      className={cn(
        "group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden",
        className,
      )}
      {...props}
    />
  );
}

/**
 * What scrolls. Give it an aria-label naming the conversation. Hides its scrollbar thumb and track while following a
 * stream (hideScrollbarWhileFollowing, on by default), keeping the stable gutter so the column does not shift.
 */
export function MessageScrollerViewport({
  className,
  hideScrollbarWhileFollowing = true,
  ...props
}: ComponentProps<typeof MessageScrollerPrimitive.Viewport> & {
  hideScrollbarWhileFollowing?: boolean;
}) {
  return (
    <MessageScrollerPrimitive.Viewport
      data-slot="message-scroller-viewport"
      data-hide-scrollbar-following={hideScrollbarWhileFollowing ? "" : undefined}
      className={cn(
        "size-full min-h-0 min-w-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] [scrollbar-width:thin] contain-content data-pending-scroll:invisible",
        className,
      )}
      {...props}
    />
  );
}

/** The messages' column, at least the viewport's height. */
export function MessageScrollerContent({
  className,
  ...props
}: ComponentProps<typeof MessageScrollerPrimitive.Content>) {
  return (
    <MessageScrollerPrimitive.Content
      data-slot="message-scroller-content"
      className={cn("flex h-max min-h-full flex-col gap-6", className)}
      {...props}
    />
  );
}

/**
 * One message. A user's message is a scrollAnchor: sending one scrolls it to the top, with the reply growing below.
 * Messages off screen skip their layout and paint until they come near.
 */
export function MessageScrollerItem({
  className,
  scrollAnchor = false,
  ...props
}: ComponentProps<typeof MessageScrollerPrimitive.Item>) {
  return (
    <MessageScrollerPrimitive.Item
      data-slot="message-scroller-item"
      scrollAnchor={scrollAnchor}
      className={cn(
        "min-w-0 shrink-0 [contain-intrinsic-size:auto_10rem] [content-visibility:auto]",
        className,
      )}
      {...props}
    />
  );
}

/** Jumps to the conversation's end (or start); it shows only while there is more that way. */
export function MessageScrollerButton({
  direction = "end",
  className,
  children,
  render,
  ...props
}: ComponentProps<typeof MessageScrollerPrimitive.Button>) {
  return (
    <MessageScrollerPrimitive.Button
      data-slot="message-scroller-button"
      data-direction={direction}
      direction={direction}
      className={cn(
        "absolute start-1/2 z-20 -translate-x-1/2 rounded-full border border-border bg-background text-foreground hover:bg-muted rtl:translate-x-1/2",
        "transition-[translate,scale,opacity] duration-200 motion-reduce:transition-none",
        "data-[active=false]:pointer-events-none data-[active=false]:scale-95 data-[active=false]:opacity-0",
        "data-[active=true]:translate-y-0 data-[active=true]:scale-100 data-[active=true]:opacity-100",
        "data-[direction=end]:bottom-4 data-[direction=end]:data-[active=false]:translate-y-full",
        "data-[direction=start]:top-4 data-[direction=start]:data-[active=false]:-translate-y-full data-[direction=start]:[&_svg]:rotate-180",
        className,
      )}
      render={render ?? <Button variant="secondary" size="icon" />}
      {...props}
    >
      {children ?? (
        <>
          <ArrowDown />
          <span className="sr-only">
            {direction === "end" ? "Scroll to latest" : "Scroll to start"}
          </span>
        </>
      )}
    </MessageScrollerPrimitive.Button>
  );
}
