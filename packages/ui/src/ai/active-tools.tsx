"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../components/button.js";
import { cn } from "../lib/utils.js";

/**
 * A tool that is on for the next messages, or a choice other than the default, shown as a chip beside the composer's
 * "+". off takes it off; without it the chip only shows it, as for something the conversation sets.
 */
export type ActiveTool = {
  id: string;
  label: string;
  icon?: ReactNode;
  off?: { label: string; run: () => void };
};

/**
 * The chips of what is on, for AIComposer's active: they keep to the composer's one row, shrinking to their icons as
 * they fill it, then scrolling. onOff is told once a chip is taken off, to move the focus that went with it.
 */
export function ActiveTools({
  tools,
  onOff,
  className,
}: {
  tools: ActiveTool[];
  onOff?: () => void;
  className?: string;
}) {
  if (tools.length === 0) return null;
  return (
    <ul
      data-slot="active-tools"
      aria-label="Active tools"
      className={cn(
        "no-scrollbar flex h-(--control) min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain px-1",
        className,
      )}
    >
      {tools.map(({ id, label, icon, off }) => (
        <li key={id} className="flex min-w-14 max-w-48 items-stretch">
          {off ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-w-0 shrink rounded-full"
              aria-label={`${label}: ${off.label}`}
              onClick={() => {
                off.run();
                onOff?.();
              }}
            >
              {icon}
              <span className="truncate">{label}</span>
              <X className="opacity-60" />
            </Button>
          ) : (
            <span className="flex h-7 min-w-0 items-center gap-1 rounded-full bg-secondary px-2.5 text-secondary-foreground text-xs [&_svg]:size-3.5 [&_svg]:shrink-0">
              {icon}
              <span className="truncate">{label}</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
