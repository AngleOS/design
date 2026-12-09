import type { ComponentProps } from "react";
import { MAIN_COLUMN_ID } from "../lib/main-column.js";
import { cn } from "../lib/utils.js";
import { PageSidebarTriggers } from "./page-sidebar-trigger.js";

/**
 * The page widths, in place of a width picked by hand per page: slim for a sign-in card or one form on its own, narrow
 * for lists and forms, reading for detail pages and chat, wide for galleries and studios, full for an area with its own
 * nav (SectionFrame).
 */
export type PageWidth = "slim" | "narrow" | "reading" | "wide" | "full";

export const pageWidths: Record<PageWidth, string> = {
  slim: "max-w-sm",
  narrow: "max-w-2xl",
  reading: "max-w-3xl",
  wide: "max-w-5xl",
  full: "max-w-6xl",
};

/**
 * column: a page in an app's frame, whose PageColumn gives it the gutters and whose SidebarInset is the main landmark.
 * center: a page of its own with one thing in the middle of the screen, as a sign-in card, a welcome step or a status
 * screen. document: a page of its own read top to bottom, as a legal page or a shared chat. The last two are the main
 * landmark, as tall as the screen at least, and keep their content clear of the notch, the rounded corners and the
 * home indicator.
 */
export type PageLayout = "column" | "center" | "document";

const defaultWidths: Record<PageLayout, PageWidth> = { column: "narrow", center: "narrow", document: "reading" };

// The gutters are 16 px on a phone and 24 px from sm, each at least the safe area's inset on its side.
const gutters = "p-safe-4 sm:p-safe-6";

/**
 * A page's container: its width, its gutters where it stands on its own, and the vertical rhythm between its
 * blocks, so a page never sets its own.
 */
export function Page({
  width,
  layout = "column",
  className,
  children,
  ...props
}: ComponentProps<"div"> & { width?: PageWidth; layout?: PageLayout }) {
  const size = width ?? defaultWidths[layout];
  if (layout === "column") {
    return (
      <div
        data-slot="page"
        data-width={size}
        data-layout={layout}
        className={cn("mx-auto grid w-full content-start gap-4 sm:gap-6", pageWidths[size], className)}
        {...props}
      >
        {children}
      </div>
    );
  }
  if (layout === "document") {
    return (
      <main
        data-slot="page"
        data-width={size}
        data-layout={layout}
        className={cn("mx-auto flex min-h-dvh w-full flex-col gap-8", gutters, "sm:py-8", pageWidths[size], className)}
        {...props}
      >
        {children}
      </main>
    );
  }
  return (
    <main
      data-slot="page"
      data-width={size}
      data-layout={layout}
      className={cn("flex min-h-dvh flex-col", gutters)}
      {...props}
    >
      {/* className styles what's centred, the content, not the screen. */}
      <div className={cn("m-auto flex w-full flex-col gap-6 sm:gap-8", pageWidths[size], className)}>{children}</div>
    </main>
  );
}

/**
 * The column of an app's frame that its pages render in, beside the sidebar and under the app's header: the gutters
 * (16 px on a phone, 24 px from md, each at least the safe area's inset at the sides and the foot), the @container/main
 * its pages' container queries measure (useMainColumnAtLeast too, by its id), and PageSidebarTriggers. The header above
 * it keeps the top clear of the notch.
 */
export function PageColumn({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div
      id={MAIN_COLUMN_ID}
      data-slot="page-column"
      className={cn(
        "@container/main flex flex-1 flex-col p-4 pr-[max(1rem,var(--safe-right))] pl-[max(1rem,var(--safe-left))] max-sm:pb-[max(1rem,var(--safe-bottom))] md:p-6 md:pr-[max(1.5rem,var(--safe-right))] md:pl-[max(1.5rem,var(--safe-left))]",
        className,
      )}
      {...props}
    >
      <PageSidebarTriggers>{children}</PageSidebarTriggers>
    </div>
  );
}
