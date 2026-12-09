import type { ReactNode } from "react";
import { cn } from "../lib/utils.js";
import { Card, CardContent, CardHeader } from "./card.js";
import { type PageWidth, pageWidths } from "./page.js";
import { type Back, BackLink } from "./page-header.js";
import { WithSidebarTrigger } from "./page-sidebar-trigger.js";
import { Skeleton } from "./skeleton.js";

// What a route paints the moment it's navigated to (Next's loading.tsx), shaped like the page that replaces it so
// nothing jumps when the data arrives. Each says it's loading once, to a screen reader.

function Loading({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className={className} aria-busy="true">
      <span className="sr-only" role="status">
        Loading…
      </span>
      {children}
    </div>
  );
}

const keys = (n: number) => Array.from({ length: n }, (_, i) => `k${i}`);

/**
 * Any page: a title over a few blocks of content, as wide as the page it stands for (narrow, the most). A sub-page's
 * way back is there from the first paint, as its PageHeader draws it, so it can be left before it loads; a list page
 * names the shape of its list.
 */
export function PageSkeleton({
  width = "narrow",
  back,
  list,
}: {
  width?: PageWidth;
  back?: Back;
  list?: ListVariant;
}) {
  const title = <Skeleton className="h-8 w-48" />;
  return (
    <Loading className={cn("mx-auto grid w-full gap-6", pageWidths[width])}>
      {back ? (
        <div className="grid gap-2">
          <WithSidebarTrigger>
            <BackLink {...back} />
          </WithSidebarTrigger>
          {title}
        </div>
      ) : (
        <WithSidebarTrigger>{title}</WithSidebarTrigger>
      )}
      <Skeleton className="h-4 w-full max-w-md" />
      {list ? <ListRows variant={list} rows={6} /> : keys(3).map((k) => <Skeleton key={k} className="h-24" />)}
    </Loading>
  );
}

/** rows: a line each, as chats and files; cards: a bordered card each. */
export type ListVariant = "rows" | "cards";

/** A list inside a page while it loads in the browser, in place of a bare spinner. */
export function ListSkeleton({ rows = 5, variant = "rows" }: { rows?: number; variant?: ListVariant }) {
  return (
    <Loading className="grid">
      <ListRows variant={variant} rows={rows} />
    </Loading>
  );
}

function ListRows({ variant, rows }: { variant: ListVariant; rows: number }) {
  if (variant === "cards") {
    return (
      <div className="grid gap-3">
        {keys(rows).map((k) => (
          <div key={k} className="grid gap-2 rounded-xl border p-4">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="grid divide-y">
      {keys(rows).map((k) => (
        <div key={k} className="grid gap-2 py-3">
          <Skeleton className="h-4 w-3/5" />
          <Skeleton className="h-3 w-1/4" />
        </div>
      ))}
    </div>
  );
}

/** A chat: turns alternating between the user's, on the right, and the reply, then the composer. */
export function TranscriptSkeleton({ back }: { back?: Back }) {
  return (
    <Loading className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 pb-6">
      <WithSidebarTrigger className="h-9">{back && <BackLink {...back} />}</WithSidebarTrigger>
      {keys(2).map((k) => (
        <div key={k} className="grid gap-6">
          <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
          <div className="grid gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-3/5" />
          </div>
        </div>
      ))}
      <Skeleton className="mt-auto h-28 rounded-2xl" />
    </Loading>
  );
}

/** A table's header and rows. */
export function TableSkeleton() {
  return (
    <Loading className="grid gap-2">
      <Skeleton className="h-9" />
      {keys(6).map((k) => (
        <Skeleton key={k} className="h-12 opacity-70" />
      ))}
    </Loading>
  );
}

/** A gallery's cards. */
export function GridSkeleton() {
  return (
    <Loading className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {keys(6).map((k) => (
        <Skeleton key={k} className="h-32" />
      ))}
    </Loading>
  );
}

/** A settings page's section cards: SectionFrame already draws the heading and the nav around them. */
export function SettingsSkeleton() {
  return (
    <Loading className="grid gap-4">
      {keys(2).map((k) => (
        <SectionSkeleton key={k} />
      ))}
    </Loading>
  );
}

/** One SectionCard, titled, while its content streams in. */
export function SectionSkeleton() {
  return (
    <Card>
      <CardHeader className="gap-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-16" />
      </CardContent>
    </Card>
  );
}
