import type * as React from "react";
import { cn } from "../lib/utils.js";

export type DeviceKind = "macos" | "windows" | "browser" | "iphone" | "plain";

export interface DeviceFrameProps extends React.ComponentProps<"div"> {
  /** Frame style around the screenshot or live preview. */
  kind?: DeviceKind;
  /** Optional window title or browser address bar text (shown on desktop/browser frames). */
  title?: string;
  /** Optional caption; wraps the frame in a `<figure>` when provided. */
  caption?: React.ReactNode;
}

function WindowDots() {
  return (
    <span className="flex items-center gap-1.5" aria-hidden="true">
      <span className="size-2.5 rounded-full bg-muted-foreground/30" />
      <span className="size-2.5 rounded-full bg-muted-foreground/30" />
      <span className="size-2.5 rounded-full bg-muted-foreground/30" />
    </span>
  );
}

function WindowsControls() {
  return (
    <svg
      viewBox="0 0 64 12"
      className="h-3 w-16 text-muted-foreground"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden="true"
    >
      <path d="M2 6h10" />
      <rect x="27" y="1" width="10" height="10" />
      <path d="M52 1l10 10M62 1L52 11" />
    </svg>
  );
}

export function DeviceFrame({
  kind = "macos",
  title,
  caption,
  className,
  children,
  ...props
}: DeviceFrameProps) {
  const frame =
    kind === "iphone" ? (
      <div
        data-slot="device-frame"
        data-kind={kind}
        className={cn(
          "mx-auto inline-flex max-w-full flex-col overflow-hidden rounded-[2.25rem] border-[6px] border-border bg-card shadow-sm",
          className,
        )}
        {...props}
      >
        <div className="flex justify-center bg-card py-2" aria-hidden="true">
          <span className="h-1.5 w-16 rounded-full bg-muted-foreground/25" />
        </div>
        <div className="overflow-hidden bg-background">{children}</div>
      </div>
    ) : (
      <div
        data-slot="device-frame"
        data-kind={kind}
        className={cn(
          "flex flex-col overflow-hidden border border-border bg-card shadow-sm",
          kind === "windows" ? "rounded-none" : "rounded-xl",
          className,
        )}
        {...props}
      >
        {kind !== "plain" && (
          <div
            data-slot="device-frame-bar"
            className="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/60 px-3 text-xs text-muted-foreground"
          >
            {kind === "macos" && (
              <>
                <WindowDots />
                {title && <span className="truncate font-medium">{title}</span>}
                <span className="w-10" aria-hidden="true" />
              </>
            )}
            {kind === "browser" && (
              <>
                <WindowDots />
                <span className="mx-auto flex max-w-sm flex-1 items-center justify-center truncate rounded-md border border-border bg-background/80 px-3 py-0.5 font-mono text-[11px] text-muted-foreground">
                  {title ?? "https://example.com"}
                </span>
                <span className="w-10" aria-hidden="true" />
              </>
            )}
            {kind === "windows" && (
              <>
                <span className="truncate font-medium">{title ?? ""}</span>
                <WindowsControls />
              </>
            )}
          </div>
        )}
        <div className="overflow-hidden bg-background">{children}</div>
      </div>
    );

  if (!caption) return frame;
  return (
    <figure data-slot="device-frame-figure" className="flex flex-col gap-2">
      {frame}
      <figcaption className="text-center text-sm text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}
