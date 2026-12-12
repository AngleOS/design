"use client";

import { Command as CommandPrimitive, defaultFilter } from "cmdk";
import { CheckIcon, ChevronLeft, SearchIcon } from "lucide-react";
import * as React from "react";
import { useKeyboardEngine } from "../hooks/use-keyboard.js";
import { useIsPhone } from "../hooks/use-mobile.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { BottomSheet } from "./bottom-sheet.js";
import { Button } from "./button.js";
import { Haptic } from "./haptic.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./dialog.js";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.js";
import { Spinner } from "./spinner.js";

/**
 * A Command filter for rows whose value is an id: a row with keywords matches by them alone (its label, its group),
 * and one without by its value. Pass it as <Command filter={commandFilter}>. Where the server searches, pass
 * shouldFilter={false} instead and render the rows it returns.
 */
function commandFilter(value: string, search: string, keywords?: string[]): number {
  return defaultFilter(keywords?.length ? keywords.join(" ") : value, search);
}

function Command({ className, ...props }: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn(
        "flex size-full flex-col overflow-hidden rounded-xl! bg-popover p-1 text-popover-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  showCloseButton = false,
  ...props
}: React.ComponentProps<typeof Dialog> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
}) {
  return (
    <Dialog {...props}>
      <DialogContent
        className={cn(
          "flex translate-y-[calc(var(--safe-top)+1rem)] flex-col overflow-hidden rounded-xl! p-0 sm:translate-y-[calc(var(--visible-height,100dvh)/3)]",
          className,
        )}
        showCloseButton={showCloseButton}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

// The command box's search field: a phone's keyboard shows a Search key and leaves the query as typed, and the keyboard
// engine brings it into view, wherever the box is (a dialog, a popover, a sheet).
function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Input>) {
  useKeyboardEngine();
  return (
    <div
      data-slot="command-input-wrapper"
      className="-mx-1 flex h-(--control) shrink-0 pointer-coarse:min-h-11 items-center gap-2 border-b px-3"
    >
      <SearchIcon aria-hidden className="size-4 shrink-0 opacity-50" />
      <CommandPrimitive.Input
        data-slot="command-input"
        enterKeyHint="search"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className={cn(
          "flex h-full w-full scroll-my-4 bg-transparent text-base outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11 md:pointer-fine:text-sm",
          className,
        )}
        {...props}
      />
    </div>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        "no-scrollbar max-h-80 scroll-py-1 overflow-x-hidden overflow-y-auto overscroll-contain pb-2 outline-none in-data-[slot=sheet-content]:max-h-none in-data-[slot=sheet-content]:min-h-0 in-data-[slot=sheet-content]:flex-1",
        className,
      )}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn("py-6 text-center text-sm", className)}
      {...props}
    />
  );
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        "overflow-hidden p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn("-mx-1 h-px bg-border", className)}
      {...props}
    />
  );
}

function CommandItem({
  className,
  haptics,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Item> & { haptics?: boolean }) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        pressRow,
        "group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 pointer-coarse:min-h-11 text-sm outline-hidden select-none in-data-[slot=dialog-content]:rounded-lg! data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-selected:bg-muted data-selected:text-foreground press:bg-muted press:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-selected:*:[svg]:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
      <CheckIcon
        aria-hidden
        className="ml-auto opacity-0 group-has-data-[slot=command-shortcut]/command-item:hidden group-data-[checked=true]/command-item:opacity-100"
      />
      {haptics !== false && <Haptic kind="row" enabled={haptics} />}
    </CommandPrimitive.Item>
  );
}

/** Rows still on their way, as a search the server runs: a spinner and what is loading, announced once. */
function CommandLoading({
  className,
  label = "Loading…",
  ...props
}: Omit<React.ComponentProps<typeof CommandPrimitive.Loading>, "label"> & { label?: string }) {
  return (
    <CommandPrimitive.Loading
      data-slot="command-loading"
      label={label}
      className={cn("flex items-center gap-2 px-3 py-3 text-sm text-muted-foreground", className)}
      {...props}
    >
      <Spinner aria-hidden role={undefined} aria-label={undefined} />
      {props.children ?? label}
    </CommandPrimitive.Loading>
  );
}

/** Rows that couldn't load: what went wrong, and a way to try again. */
function CommandError({
  className,
  children,
  onRetry,
  ...props
}: React.ComponentProps<"div"> & { onRetry?: () => void }) {
  return (
    <div
      data-slot="command-error"
      role="alert"
      className={cn("flex items-center gap-2 px-3 py-3 text-sm text-destructive", className)}
      {...props}
    >
      <span className="min-w-0 flex-1">{children}</span>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/**
 * Pages of a Command, as "Chat with agent…" opening its agents in place: push one to open it, and Backspace in the
 * empty search goes back a page. Spread commandProps on the Command: they take the Backspace, and move the selection
 * to the first row of each page, as cmdk would otherwise keep it on a row the page took away.
 */
function useCommandPages<Page = string>() {
  const [pages, setPages] = React.useState<Page[]>([]);
  const [value, setValue] = React.useState("");
  const push = React.useCallback((page: Page) => {
    setPages((open) => [...open, page]);
    setValue("");
  }, []);
  const pop = React.useCallback(() => {
    setPages((open) => open.slice(0, -1));
    setValue("");
  }, []);
  const reset = React.useCallback(() => {
    setPages([]);
    setValue("");
  }, []);
  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent) => {
      const target = event.target as HTMLInputElement;
      if (event.key !== "Backspace" || target.tagName !== "INPUT" || target.value !== "") return;
      if (pages.length === 0) return;
      event.preventDefault();
      pop();
    },
    [pages.length, pop],
  );
  return {
    pages,
    page: pages.at(-1),
    push,
    pop,
    reset,
    commandProps: { value, onValueChange: setValue, onKeyDown },
  };
}

/** Where a Command's pages have gone: a Back button and the open pages' names, above its search. */
function CommandBreadcrumb({
  pages,
  onBack,
  className,
  ...props
}: React.ComponentProps<"nav"> & { pages: string[]; onBack: () => void }) {
  if (pages.length === 0) return null;
  return (
    <nav
      data-slot="command-breadcrumb"
      aria-label="Pages"
      className={cn("-mx-1 flex min-w-0 shrink-0 items-center gap-1 border-b px-1 py-1 text-sm", className)}
      {...props}
    >
      <Button variant="ghost" size="sm" onClick={onBack}>
        <ChevronLeft aria-hidden />
        Back
      </Button>
      <ol className="flex min-w-0 items-center gap-1 text-muted-foreground">
        {pages.map((page, i) => (
          <li
            key={`${i}-${page}`}
            aria-current={i === pages.length - 1 ? "page" : undefined}
            className="truncate before:me-1 before:content-['/'] aria-[current=page]:text-foreground"
          >
            {page}
          </li>
        ))}
      </ol>
    </nav>
  );
}

const defaultHints = [
  { keys: ["↑", "↓"], label: "Navigate" },
  { keys: ["↵"], label: "Select" },
  { keys: ["Esc"], label: "Close" },
];

/** The keys a Command answers to, under its list. A touch screen has none of them, so it shows only with a mouse. */
function CommandFooter({
  hints = defaultHints,
  className,
  ...props
}: React.ComponentProps<"div"> & { hints?: { keys: string[]; label: string }[] }) {
  return (
    <div
      data-slot="command-footer"
      className={cn(
        "-mx-1 -mb-1 flex shrink-0 items-center gap-4 border-t px-3 py-2 text-xs text-muted-foreground pointer-coarse:hidden",
        className,
      )}
      {...props}
    >
      {hints.map(({ keys, label }) => (
        <span key={label} className="flex items-center gap-1">
          {keys.map((key) => (
            <kbd
              key={key}
              className="min-w-5 rounded-sm border bg-muted px-1 text-center font-sans text-muted-foreground"
            >
              {key}
            </kbd>
          ))}
          {label}
        </span>
      ))}
    </div>
  );
}

/**
 * A Command anchored to what opens it: a popover from md, and a bottom sheet on a phone, where a popover's search
 * would sit under the keyboard. On a phone the sheet takes focus instead of the search box, so the keyboard stays down
 * and the list shows first; pass onOpenAutoFocus to override. title names it to screen readers, and heads the sheet.
 */
function CommandPopover({
  open,
  onOpenChange,
  trigger,
  title,
  align = "start",
  modal,
  onOpenAutoFocus,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: React.ReactNode;
  title: string;
  align?: "start" | "center" | "end";
  modal?: boolean;
  onOpenAutoFocus?: (event: Event) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const phone = useIsPhone();
  if (phone) {
    return (
      <BottomSheet
        open={open}
        onOpenChange={onOpenChange}
        trigger={trigger}
        title={title}
        bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pb-2"
        onOpenAutoFocus={
          onOpenAutoFocus ??
          ((event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          })
        }
      >
        {children}
      </BottomSheet>
    );
  }
  return (
    <Popover modal={modal} open={open} onOpenChange={onOpenChange}>
      {trigger && <PopoverTrigger asChild>{trigger}</PopoverTrigger>}
      <PopoverContent
        aria-label={title}
        align={align}
        onOpenAutoFocus={onOpenAutoFocus}
        className={cn("max-h-(--radix-popover-content-available-height) w-80 gap-0 overflow-hidden p-0", className)}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

function CommandShortcut({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground group-data-selected/command-item:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  Command,
  CommandBreadcrumb,
  CommandDialog,
  CommandEmpty,
  CommandError,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandPopover,
  CommandSeparator,
  CommandShortcut,
  commandFilter,
  useCommandPages,
};
