"use client";

import { cn } from "../lib/utils.js";
import { CopyButton } from "./copy-button.js";

// One line to copy, such as an install command: mono text and a copy button, in CodeBlock's box. It never loads the
// highlighter, so a page that shows only a command keeps CodeBlock's grammars out of its build.
export function CodeLine({ code, label = "Copy", className }: { code: string; label?: string; className?: string }) {
  return (
    // Code reads left to right even on a right-to-left page.
    <div
      dir="ltr"
      data-slot="code-line"
      className={cn(
        "not-prose flex min-w-0 items-center gap-1 rounded-2xl border bg-sunken py-1 pr-1 pl-3 text-foreground sm:pl-4",
        className,
      )}
    >
      {/* Focusable so a keyboard can scroll a line wider than its box. */}
      <pre
        tabIndex={0}
        className="no-scrollbar min-w-0 flex-1 overflow-x-auto py-1.5 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <code>{code}</code>
      </pre>
      <CopyButton label={label} text={code} className="text-muted-foreground hover:bg-background/60" />
    </div>
  );
}
