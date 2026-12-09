import type { ReactNode } from "react";

/** An empty state's or an error's title: the page's h1 on a page of its own, an h2 under a page's h1. */
export function StateTitle({ level, byClock = false, children }: { level: 1 | 2; byClock?: boolean; children: ReactNode }) {
  const Tag = level === 1 ? "h1" : "h2";
  return (
    <Tag
      data-slot="state-title"
      className="wrap-anywhere font-semibold text-2xl tracking-tight"
      // A title by the clock may have turned between the server's render and hydration: the server's stands until the
      // next render rather than failing hydration.
      suppressHydrationWarning={byClock}
    >
      {children}
    </Tag>
  );
}
