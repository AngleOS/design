"use client";

import { type LucideIcon, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button.js";
import { useShell, useShellLink } from "./shell.js";
import { StateTitle } from "./state-title.js";

/**
 * The next step from an empty state: a page to go to, or something to do on this one (run it now, show the whole
 * list). One without it says why there is none.
 */
export type EmptyAction = { label: string } & ({ href: string } | { onClick: () => void; disabled?: boolean });

/** A page with nothing on it yet, or a section of one: its title, why it's empty, and the next step. */
export function EmptyState({
  title,
  level = 1,
  mark = false,
  byClock = false,
  action,
  children,
}: {
  title: string;
  /** The title is by the clock, as a greeting by the time of day. */
  byClock?: boolean;
  /** 2 inside a page that has its own h1. */
  level?: 1 | 2;
  /** Show the ShellProvider's mark above the title, where nothing else on the page names the product. */
  mark?: boolean;
  action?: EmptyAction;
  children: ReactNode;
}) {
  const { mark: Mark } = useShell();
  return (
    <section data-slot="empty-state" className="m-auto max-w-md space-y-2 text-center">
      {mark && Mark && <Mark className="mx-auto mb-4 h-6" />}
      <StateTitle level={level} byClock={byClock}>
        {title}
      </StateTitle>
      <p className="text-muted-foreground">{children}</p>
      {action && <ActionButton action={action} className="mt-4" />}
    </section>
  );
}

type EmptyNoteProps =
  | {
      variant?: "empty";
      title?: string;
      /** In place of the ShellProvider's mark, for a list whose own icon says what it holds. */
      icon?: LucideIcon;
      action?: EmptyAction;
      children?: ReactNode;
    }
  | {
      /** A search or filter that found nothing: says so, with the way back to the whole list. */
      variant: "search";
      query: string;
      onClear: () => void;
      children?: ReactNode;
    };

/** An empty list inside a page: its icon, or the mark, above the hint. */
export function EmptyNote(props: EmptyNoteProps) {
  if (props.variant === "search") {
    return (
      <NoteFrame
        icon={SearchX}
        title={`Nothing matches ‘${props.query}’`}
        hint={props.children}
        action={
          <Button variant="outline" onClick={props.onClear}>
            Clear search
          </Button>
        }
      />
    );
  }
  const { title, icon, action, children } = props;
  return <NoteFrame icon={icon} title={title} hint={children} action={action && <ActionButton action={action} />} />;
}

function NoteFrame({
  icon: Icon,
  title,
  hint,
  action,
}: {
  icon?: LucideIcon;
  title?: string;
  hint: ReactNode;
  action: ReactNode;
}) {
  const { mark: Mark } = useShell();
  return (
    <div data-slot="empty-note" className="flex flex-col items-center gap-3 py-8 text-center">
      {Icon ? <Icon className="size-5 text-muted-foreground" aria-hidden /> : Mark && <Mark className="h-5" />}
      <div className="grid max-w-sm gap-1 text-sm">
        {title && <p className="font-medium">{title}</p>}
        {hint && <p className="text-muted-foreground">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

function ActionButton({ action, className }: { action: EmptyAction; className?: string }) {
  const Link = useShellLink();
  if ("onClick" in action) {
    return (
      <Button className={className} onClick={action.onClick} disabled={action.disabled}>
        {action.label}
      </Button>
    );
  }
  return (
    <Button asChild className={className}>
      <Link href={action.href}>{action.label}</Link>
    </Button>
  );
}
