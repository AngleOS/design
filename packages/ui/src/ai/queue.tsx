import { CornerDownRight, type LucideIcon, Paperclip } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { IconAction } from "../components/icon-action.js";
import { cn } from "../lib/utils.js";

// Messages waiting to be sent while a reply streams, as chips stacked above the composer, each with its actions.

export function Queue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="mb-2 flex flex-col gap-1">
      {children}
    </ul>
  );
}

export function QueueItem({ className, ...props }: ComponentProps<"li">) {
  return (
    <li
      className={cn("flex min-w-0 items-center gap-2 rounded-2xl border bg-muted/40 py-1 pr-1 pl-3 text-sm", className)}
      {...props}
    />
  );
}

export function QueueItemContent({ children }: { children: ReactNode }) {
  return (
    <>
      <CornerDownRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </>
  );
}

// count is how many images and files the message carries.
export function QueueItemAttachments({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground">
      <Paperclip aria-hidden className="size-3.5" />
      {count}
      <span className="sr-only">{count === 1 ? " attachment" : " attachments"}</span>
    </span>
  );
}

export function QueueItemActions({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center">{children}</div>;
}

// An icon action named by label in its tooltip and to screen readers: "Remove queued message".
export function QueueItemAction({
  icon: Icon,
  label,
  className,
  ...props
}: { icon: LucideIcon; label: string } & Omit<ComponentProps<typeof IconAction>, "children" | "label">) {
  return (
    <IconAction label={label} className={cn("rounded-full", className)} {...props}>
      <Icon aria-hidden />
    </IconAction>
  );
}
