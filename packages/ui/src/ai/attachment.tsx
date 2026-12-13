"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import * as React from "react";
import { Haptic } from "../components/haptic.js";
import { IconAction } from "../components/icon-action.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";

// A file on a message or in the composer: a thumbnail or icon, its name and size, and actions such as removing it.
// state says where its upload is: its name shimmers while it uploads or is processed, an error tints it, and idle
// (a slot waiting for a file) dashes its edge. An AttachmentTrigger over it opens the file.

const attachmentVariants = cva(
  [
    pressRow,
    "group/attachment relative flex w-fit max-w-full min-w-0 shrink-0 flex-wrap rounded-xl border bg-card text-card-foreground transition-colors duration-150 ease-out focus-within:ring-1 focus-within:ring-ring/50 has-[>a,>button]:hover:bg-muted/50 has-[>:is(a,button):active]:press:bg-muted/50 data-[state=error]:border-destructive/30 data-[state=idle]:border-dashed",
  ],
  {
    variants: {
      size: {
        default:
          "gap-2 text-sm has-data-[slot=attachment-content]:px-2.5 has-data-[slot=attachment-content]:py-2 has-data-[slot=attachment-media]:p-2",
        sm: "gap-2.5 text-xs has-data-[slot=attachment-content]:px-2 has-data-[slot=attachment-content]:py-1.5 has-data-[slot=attachment-media]:p-1.5",
        xs: "gap-1.5 rounded-lg text-xs has-data-[slot=attachment-content]:px-1.5 has-data-[slot=attachment-content]:py-1 has-data-[slot=attachment-media]:p-1",
      },
      orientation: {
        horizontal: "min-w-40 items-center",
        vertical: "w-24 flex-col has-data-[slot=attachment-content]:w-30",
      },
    },
  },
);

export type AttachmentState = "idle" | "uploading" | "processing" | "error" | "done";

function Attachment({
  className,
  state = "done",
  size = "default",
  orientation = "horizontal",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof attachmentVariants> & { state?: AttachmentState }) {
  return (
    <div
      data-slot="attachment"
      data-state={state}
      data-size={size}
      data-orientation={orientation}
      className={cn(attachmentVariants({ size, orientation }), className)}
      {...props}
    />
  );
}

// An image's thumbnail stays faint until its upload is done.
const attachmentMediaVariants = cva(
  "relative flex aspect-square w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-foreground group-data-[orientation=vertical]/attachment:w-full group-data-[size=sm]/attachment:w-8 group-data-[size=xs]/attachment:w-7 group-data-[size=xs]/attachment:rounded-md group-data-[state=error]/attachment:bg-destructive/10 group-data-[state=error]/attachment:text-destructive group-data-[orientation=vertical]/attachment:*:data-[slot=spinner]:size-6! [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 group-data-[orientation=vertical]/attachment:[&_svg:not([class*='size-'])]:size-6 group-data-[size=xs]/attachment:[&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      variant: {
        icon: "",
        image:
          "opacity-60 group-data-[state=done]/attachment:opacity-100 group-data-[state=idle]/attachment:opacity-100 *:[img]:aspect-square *:[img]:w-full *:[img]:object-cover",
      },
    },
    defaultVariants: {
      variant: "icon",
    },
  },
);

function AttachmentMedia({
  className,
  variant = "icon",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof attachmentMediaVariants>) {
  return (
    <div
      data-slot="attachment-media"
      data-variant={variant}
      className={cn(attachmentMediaVariants({ variant }), className)}
      {...props}
    />
  );
}

function AttachmentContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-content"
      className={cn(
        "max-w-full min-w-0 flex-1 leading-tight group-data-[orientation=vertical]/attachment:px-1",
        className,
      )}
      {...props}
    />
  );
}

function AttachmentTitle({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-title"
      className={cn(
        "block max-w-full min-w-0 truncate font-medium group-data-[state=processing]/attachment:shimmer group-data-[state=uploading]/attachment:shimmer",
        className,
      )}
      {...props}
    />
  );
}

function AttachmentDescription({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="attachment-description"
      className={cn(
        "mt-0.5 block max-w-full min-w-0 truncate text-xs text-muted-foreground group-data-[state=error]/attachment:text-destructive",
        className,
      )}
      {...props}
    />
  );
}

// Above the trigger, so an action is its own tap rather than opening the file. A vertical attachment's actions float
// over its thumbnail's corner.
function AttachmentActions({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="attachment-actions"
      className={cn(
        "relative z-20 flex shrink-0 items-center group-data-[orientation=vertical]/attachment:absolute group-data-[orientation=vertical]/attachment:top-3 group-data-[orientation=vertical]/attachment:right-3 group-data-[orientation=vertical]/attachment:gap-1",
        className,
      )}
      {...props}
    />
  );
}

// An icon action, named by label in its tooltip and to screen readers: "Remove report.pdf".
function AttachmentAction({ size = "icon-xs", ...props }: React.ComponentProps<typeof IconAction>) {
  return <IconAction data-slot="attachment-action" size={size} {...props} />;
}

// Covers the whole attachment, so a tap anywhere on it opens the file; give it an aria-label naming the file.
function AttachmentTrigger({
  className,
  asChild = false,
  type,
  haptics,
  children,
  ...props
}: React.ComponentProps<"button"> & { asChild?: boolean; haptics?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  const haptic = haptics !== false && <Haptic key="haptic" kind="row" enabled={haptics} />;
  return (
    <Comp
      data-slot="attachment-trigger"
      type={asChild ? undefined : (type ?? "button")}
      className={cn("absolute inset-0 z-10 rounded-[inherit] outline-none", className)}
      {...props}
    >
      {!haptic ? (
        children
      ) : asChild ? (
        [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]
      ) : (
        <>
          {children}
          {haptic}
        </>
      )}
    </Comp>
  );
}

// Updates data-scrollable ("start", "end", "start end") directly on the DOM node so horizontal scrolling and dynamic
// attachment changes never trigger React re-renders or scroll-driven animation masks.
function syncHorizontalScrollable(el: HTMLElement) {
  const max = el.scrollWidth - el.clientWidth;
  const offset = Math.abs(el.scrollLeft);
  const start = max > 1 && offset > 1;
  const end = max > 1 && max - offset > 1;
  const next = [start && "start", end && "end"].filter(Boolean).join(" ");
  if (next) {
    if (el.getAttribute("data-scrollable") !== next) el.setAttribute("data-scrollable", next);
  } else if (el.hasAttribute("data-scrollable")) {
    el.removeAttribute("data-scrollable");
  }
}

// A row of attachments that scrolls sideways, snapping to each, and fades whichever inline edge can still scroll
// (fadeEdges, on by default).
function AttachmentGroup({
  className,
  fadeEdges = true,
  onScroll,
  ref,
  ...props
}: React.ComponentProps<"div"> & { fadeEdges?: boolean }) {
  const scroller = React.useRef<HTMLDivElement | null>(null);
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      scroller.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );

  React.useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (!fadeEdges) {
      el.removeAttribute("data-scrollable");
      return;
    }
    const update = () => syncHorizontalScrollable(el);
    update();
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    const observeAll = () => {
      if (!resize) return;
      resize.disconnect();
      for (const box of [el, ...el.children]) resize.observe(box);
    };
    observeAll();
    const mutations =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(() => {
            observeAll();
            update();
          });
    mutations?.observe(el, { childList: true });
    return () => {
      resize?.disconnect();
      mutations?.disconnect();
    };
  }, [fadeEdges]);

  return (
    <div
      ref={setRef}
      data-slot="attachment-group"
      data-fade-edges={fadeEdges ? "" : undefined}
      onScroll={(event) => {
        if (fadeEdges) syncHorizontalScrollable(event.currentTarget);
        onScroll?.(event);
      }}
      className={cn(
        "no-scrollbar flex min-w-0 snap-x snap-mandatory scroll-px-1 gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain py-1 *:data-[slot=attachment]:flex-none *:data-[slot=attachment]:snap-start",
        className,
      )}
      {...props}
    />
  );
}

export {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
};
