"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { Slot, Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";
import { pressControl } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { Haptic } from "./haptic.js";

const TabsContext = React.createContext<{ haptics?: boolean }>({});

function Tabs({
  className,
  orientation = "horizontal",
  haptics,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root> & {
  // Selection haptic for triggers in these tabs: on by default, off with `haptics={false}` or `level="off"`.
  haptics?: boolean;
}) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn("group/tabs flex gap-2 data-horizontal:flex-col", className)}
      {...props}
    >
      <TabsContext value={{ haptics }}>{children}</TabsContext>
    </TabsPrimitive.Root>
  );
}

const tabsListVariants = cva(
  "group/tabs-list no-scrollbar inline-flex w-fit max-w-full items-center justify-start overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-lg p-[3px] text-muted-foreground group-data-horizontal/tabs:h-(--control) pointer-coarse:group-data-horizontal/tabs:h-auto group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default: "bg-muted",
        line: "gap-1 bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  haptics,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & {
  // A selection haptic on tap (Haptic): on by default, off with `haptics={false}` or `level="off"`.
  haptics?: boolean;
}) {
  const context = React.useContext(TabsContext);
  const resolvedHaptics = haptics ?? context.haptics;
  const haptic = resolvedHaptics !== false && (
    <Haptic
      key="haptic"
      kind="selection"
      enabled={resolvedHaptics}
      className="pointer-coarse:inset-[min(0px,calc((100%-2.75rem)/2))]"
    />
  );
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        pressControl,
        "relative inline-flex h-[calc(100%-1px)] flex-1 pointer-coarse:min-h-11 pointer-coarse:min-w-11 items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 py-0.5 text-sm font-medium whitespace-nowrap text-muted-foreground group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 group-data-[variant=default]/tabs-list:data-active:shadow-sm group-data-[variant=line]/tabs-list:data-active:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "group-data-[variant=line]/tabs-list:rounded-none group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent dark:group-data-[variant=line]/tabs-list:data-active:border-transparent dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent",
        "data-active:bg-background data-active:text-foreground dark:data-active:border-border/50 dark:data-active:bg-background dark:data-active:text-foreground",
        "pointer-coarse:before:absolute pointer-coarse:before:inset-[min(0px,calc((100%-2.75rem)/2))]",
        "after:absolute after:bg-foreground after:opacity-0 after:transition-opacity group-data-horizontal/tabs:after:inset-x-0 group-data-horizontal/tabs:after:bottom-[-3px] group-data-horizontal/tabs:after:h-0.5 group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-1 group-data-vertical/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:after:bg-primary group-data-[variant=line]/tabs-list:data-active:after:opacity-100",
        className,
      )}
      {...props}
    >
      {!haptic ? (
        children
      ) : props.asChild ? (
        [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]
      ) : (
        <>
          {children}
          {haptic}
        </>
      )}
    </TabsPrimitive.Trigger>
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants };
