"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { type ComponentProps, createContext, useContext } from "react";
import { useFocusAfterRow } from "../lib/row-focus.js";
import type { LinkComponent } from "../marketing/types.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { Haptic } from "./haptic.js";

// shadcn's Item, as one shape for every list of things. An ItemGroup is the list: outline is one bordered box with a
// line between rows, plain is borderless rows that light up under the pointer. An Item with href is a link from edge
// to edge, through its ItemTitle's link stretched over the row, so its name is the title and its ItemActions, raised
// above that link, stay buttons of their own. The link is an <a> unless linkComponent is the app's (Next's Link).

type GroupVariant = "outline" | "plain";

const GroupContext = createContext<GroupVariant | undefined>(undefined);
const LinkContext = createContext<{ href: string; Link: LinkComponent; haptics?: boolean } | undefined>(undefined);

const groupVariants: Record<GroupVariant, string> = {
  outline: "divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70 bg-card/50",
  plain: "gap-1",
};

function ItemGroup({
  variant = "outline",
  className,
  ...props
}: ComponentProps<"div"> & { variant?: GroupVariant }) {
  return (
    <GroupContext value={variant}>
      <div
        role="list"
        data-slot="item-group"
        data-variant={variant}
        className={cn("flex flex-col", groupVariants[variant], className)}
        {...props}
      />
    </GroupContext>
  );
}

const itemVariants = cva(
  [
    pressRow,
    "group/item relative flex min-w-0 flex-wrap items-center text-sm transition-colors data-[link]:hover:bg-muted/50 data-[link]:press:bg-muted/50",
  ],
  {
    variants: {
      size: {
        default: "gap-3 px-4 py-3",
        sm: "gap-2.5 px-3 py-2 pointer-coarse:min-h-11",
      },
      // A row of an outline group takes the group's border; one on its own has its own. No content-visibility:auto:
      // rows hold wrapped content of any height (a description on a 390px phone), so a fixed contain-intrinsic-size
      // would shift whatever is below the group once the row paints.
      in: {
        outline: "",
        plain: "rounded-lg",
        alone: "overflow-hidden rounded-xl border",
      },
    },
    defaultVariants: { size: "default", in: "alone" },
  },
);

function Item({
  href,
  linkComponent = "a",
  haptics,
  size,
  className,
  ...props
}: ComponentProps<"div"> &
  VariantProps<typeof itemVariants> & { href?: string; linkComponent?: LinkComponent; haptics?: boolean }) {
  const group = useContext(GroupContext);
  const focus = useFocusAfterRow<HTMLDivElement>(group !== undefined);
  return (
    <LinkContext value={href ? { href, Link: linkComponent, haptics } : undefined}>
      <div
        {...focus}
        role={group ? "listitem" : undefined}
        data-slot="item"
        data-link={href ? "" : undefined}
        className={cn(itemVariants({ size, in: group ?? "alone" }), className)}
        {...props}
      />
    </LinkContext>
  );
}

const itemMediaVariants = cva(
  "flex shrink-0 items-center justify-center gap-2 [&_svg]:pointer-events-none",
  {
    variants: {
      variant: {
        default: "bg-transparent [&_svg:not([class*='size-'])]:size-4 [&_svg]:text-muted-foreground",
        icon: "size-8 rounded-md border bg-muted [&_svg:not([class*='size-'])]:size-4",
        image: "size-10 overflow-hidden rounded-md [&_img]:size-full [&_img]:object-cover",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function ItemMedia({
  variant,
  className,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>) {
  return (
    <div
      data-slot="item-media"
      data-variant={variant}
      className={cn(itemMediaVariants({ variant }), className)}
      {...props}
    />
  );
}

function ItemContent({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="item-content"
      className={cn("flex min-w-0 flex-1 flex-col gap-0.5", className)}
      {...props}
    />
  );
}

function ItemTitle({ className, children, ...props }: ComponentProps<"div">) {
  const link = useContext(LinkContext);
  const group = useContext(GroupContext);
  return (
    <div
      data-slot="item-title"
      className={cn("flex min-w-0 items-center gap-2 font-medium leading-snug wrap-anywhere", className)}
      {...props}
    >
      {link ? (
        <link.Link
          href={link.href}
          className={cn(
            "outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset",
            group === "plain" && "after:rounded-lg",
          )}
        >
          {children}
          {link.haptics !== false && <Haptic kind="row" enabled={link.haptics} />}
        </link.Link>
      ) : (
        children
      )}
    </div>
  );
}

function ItemDescription({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-slot="item-description"
      className={cn("line-clamp-2 text-muted-foreground wrap-anywhere", className)}
      {...props}
    />
  );
}

function ItemActions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="item-actions"
      className={cn("relative z-10 flex shrink-0 items-center gap-2", className)}
      {...props}
    />
  );
}

export { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle };
