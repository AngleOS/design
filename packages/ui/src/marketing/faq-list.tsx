import { ChevronDown } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/utils.js";
import { type LinkComponent, linkProps, type NavLink } from "./types.js";

export interface FaqItem {
  id?: string;
  question: string;
  answer: React.ReactNode;
  /** Optional follow-up link rendered beneath the answer. */
  more?: NavLink;
}

export interface FaqListProps extends React.ComponentProps<"div"> {
  items: readonly FaqItem[];
  /** Zero-based index (or indices) expanded initially. */
  defaultOpen?: number | readonly number[];
  /** Optional router link component (defaults to `<a>`). */
  linkComponent?: LinkComponent;
}

export function FaqList({
  items,
  defaultOpen,
  linkComponent: Link = "a",
  className,
  ...props
}: FaqListProps) {
  const openSet = new Set(
    defaultOpen === undefined ? [] : typeof defaultOpen === "number" ? [defaultOpen] : defaultOpen,
  );
  return (
    <div
      data-slot="faq-list"
      className={cn("divide-y divide-border rounded-xl border border-border bg-card text-card-foreground", className)}
      {...props}
    >
      {items.map((item, index) => (
        <details
          key={item.id ?? item.question}
          data-slot="faq-item"
          open={openSet.has(index) || undefined}
          className="group px-5 py-4"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm font-medium text-card-foreground outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card [&::-webkit-details-marker]:hidden">
            <span>{item.question}</span>
            <ChevronDown
              className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {typeof item.answer === "string" ? <p>{item.answer}</p> : item.answer}
            {item.more && (
              <Link
                {...linkProps(item.more)}
                className="mt-2 inline-block font-medium text-foreground underline underline-offset-4 hover:text-primary"
              >
                {item.more.label}
              </Link>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
