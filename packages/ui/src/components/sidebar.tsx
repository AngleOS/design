"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { pressControl, pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { PanelLeftIcon, XIcon } from "lucide-react";
import { Slot } from "radix-ui";
import * as React from "react";
import { flushSync } from "react-dom";
import { Button } from "./button.js";
import { Haptic } from "./haptic.js";
import { Input } from "./input.js";
import { Separator } from "./separator.js";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "./sheet.js";
import { Skeleton } from "./skeleton.js";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip.js";
import { useIsMobile, useIsWide } from "../hooks/use-mobile.js";
import { useSidebarPeek } from "../hooks/use-sidebar-peek.js";
import { useSidebarResize } from "../hooks/use-sidebar-resize.js";
import { usePinchZoomed, useSidebarSwipe } from "../hooks/use-sidebar-swipe.js";
import { SIDEBAR_COOKIE_NAME, type SidebarDefault } from "../lib/sidebar.js";
import { SIDEBAR_WIDTH_REM } from "../lib/sidebar.js";

const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const SIDEBAR_WIDTH_MOBILE = "18rem";
const SIDEBAR_WIDTH_ICON = "3rem";
const SIDEBAR_KEYBOARD_SHORTCUT = "b";

type SidebarContextProps = {
  state: "expanded" | "collapsed";
  open: boolean;
  // Open by the "from-lg" default, which the server renders open not knowing the width: CSS collapses it below lg, so
  // a tablet's first paint is already collapsed rather than sliding shut as the page hydrates.
  openFromLg: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
  id: string;
};

const SidebarContext = React.createContext<SidebarContextProps | null>(null);

// How a Sidebar with swipe="anywhere" tells the wrapper to give the main column's sideways pans to the page.
const SidebarSwipeAreaContext = React.createContext<(on: boolean) => void>(() => {});

function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider.");
  }

  return context;
}

function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange: setOpenProp,
  className,
  style,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  defaultOpen?: SidebarDefault;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const [openMobile, setOpenMobile] = React.useState(false);
  const [swipeAnywhere, setSwipeAnywhere] = React.useState(false);
  const id = React.useId();

  // This is the internal state of the sidebar.
  // We use openProp and setOpenProp for control from outside the component.
  const [_open, _setOpen] = React.useState(defaultOpen === "from-lg" ? undefined : defaultOpen);
  const wide = useIsWide();
  const open = openProp ?? _open ?? wide;
  const setOpen = React.useCallback(
    (value: boolean | ((value: boolean) => boolean)) => {
      const openState = typeof value === "function" ? value(open) : value;
      if (setOpenProp) {
        setOpenProp(openState);
      } else {
        _setOpen(openState);
      }

      // This sets the cookie to keep the sidebar state.
      document.cookie = `${SIDEBAR_COOKIE_NAME}=${openState}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
    },
    [setOpenProp, open],
  );

  // Helper to toggle the sidebar.
  const toggleSidebar = React.useCallback(() => {
    return isMobile ? setOpenMobile((open) => !open) : setOpen((open) => !open);
  }, [isMobile, setOpen, setOpenMobile]);

  // Adds a keyboard shortcut to toggle the sidebar.
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== SIDEBAR_KEYBOARD_SHORTCUT || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      // Collapsing doesn't make the sidebar inert (focus reveals it), so focus left in it would sit off-screen.
      if (isMobile || !open || !document.activeElement?.closest('[data-slot="sidebar"]')) {
        toggleSidebar();
        return;
      }
      flushSync(toggleSidebar);
      focusCollapseButton("outside");
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebar, isMobile, open]);

  // We add a state so that we can do data-state="expanded" or "collapsed".
  // This makes it easier to style the sidebar with Tailwind classes.
  const state = open ? "expanded" : "collapsed";
  const openFromLg = open && openProp === undefined && _open === undefined;

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      state,
      open,
      openFromLg,
      setOpen,
      isMobile,
      openMobile,
      setOpenMobile,
      toggleSidebar,
      id,
    }),
    [state, open, openFromLg, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar, id],
  );

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        // styles.css gives the main column touch-action: pan-y pinch-zoom under it (Sidebar's swipe="anywhere").
        data-sidebar-swipe={swipeAnywhere ? "anywhere" : undefined}
        style={
          {
            "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
            ...style,
          } as React.CSSProperties
        }
        className={cn(
          "group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar",
          className,
        )}
        {...props}
      >
        {/* Its own provider for the menu buttons' tooltips, so it works wherever it renders, as IconAction does. */}
        <SidebarSwipeAreaContext.Provider value={setSwipeAnywhere}>
          <TooltipProvider>{children}</TooltipProvider>
        </SidebarSwipeAreaContext.Provider>
      </div>
    </SidebarContext.Provider>
  );
}

function Sidebar({
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  swipe = "edge",
  className,
  children,
  dir,
  closeOnBack = true,
  ...props
}: React.ComponentProps<"div"> & {
  side?: "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
  collapsible?: "offcanvas" | "icon" | "none";
  // On a phone, where a swipe to the right opens the sheet: from the left edge, or anywhere in the main column too.
  swipe?: "edge" | "anywhere";
  // The phone's sheet closes on back (Sheet's closeOnBack).
  closeOnBack?: boolean;
}) {
  const { isMobile, open, openFromLg, state, openMobile, setOpenMobile, id } = useSidebar();
  const container = React.useRef<HTMLDivElement>(null);
  const opener = React.useRef<Element | null>(null);
  const peek = useSidebarPeek(open, container);
  const swipes = isMobile && collapsible !== "none" && side === "left";
  const zoomed = usePinchZoomed(swipes && swipe === "anywhere");
  const anywhere = swipes && swipe === "anywhere" && !zoomed;
  const swipeRef = useSidebarSwipe(swipes, openMobile, setOpenMobile, anywhere);
  const setSwipeAnywhere = React.useContext(SidebarSwipeAreaContext);
  React.useEffect(() => {
    setSwipeAnywhere(anywhere);
    return () => setSwipeAnywhere(false);
  }, [anywhere, setSwipeAnywhere]);

  if (collapsible === "none") {
    return (
      <div
        data-slot="sidebar"
        className={cn(
          "flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  }

  if (isMobile) {
    return (
      <Sheet
        open={openMobile}
        onOpenChange={setOpenMobile}
        closeOnBack={closeOnBack}
        {...props}
      >
        <SheetContent
          ref={swipeRef}
          id={id}
          dir={dir}
          data-sidebar="sidebar"
          data-slot="sidebar"
          data-mobile="true"
          className="bg-sidebar p-0 text-sidebar-foreground data-[side=left]:w-(--sidebar-width) data-[side=right]:w-(--sidebar-width)"
          style={
            {
              "--sidebar-width": SIDEBAR_WIDTH_MOBILE,
            } as React.CSSProperties
          }
          side={side}
          showCloseButton={false}
          aria-describedby={undefined}
          // Focus goes to the sheet itself: on a phone, focusing its first control could be a search field, and that
          // would pop the keyboard over the list the user opened it for.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            opener.current = document.activeElement?.closest('[data-sidebar="trigger"]') ?? null;
            (event.currentTarget as HTMLElement).focus();
          }}
          // The button that opens it isn't the sheet's own trigger, so Radix would leave focus on the page's body. Only
          // that button gets it back: a swipe from a text field handing focus back would raise the keyboard again
          // (as BottomSheet's). Focus a link in it moved to the new page stays there.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const lost = !document.activeElement || document.activeElement === document.body;
            if (lost && opener.current instanceof HTMLElement && opener.current.isConnected) {
              opener.current.focus();
            }
            opener.current = null;
          }}
        >
          <SheetTitle className="sr-only">Menu</SheetTitle>
          {/* The sheet runs the screen's height, under the status bar; SidebarFooter owns the bottom safe area. */}
          <div className="flex h-full w-full flex-col pt-[calc(var(--safe-top)+var(--standalone-top))] pl-(--safe-left)">
            {children}
          </div>
          {/* Level with the header's first row; size="icon" is --control, 44 px on touch, tall enough for a thumb. */}
          <SheetClose asChild>
            <Button
              variant="ghost"
              size="icon"
              className="absolute top-[calc(var(--safe-top)+var(--standalone-top)+--spacing(1))] right-1"
            >
              <XIcon />
              <span className="sr-only">Close</span>
            </Button>
          </SheetClose>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div
      className="group peer hidden text-sidebar-foreground md:block"
      data-state={state}
      data-collapsible={state === "collapsed" ? collapsible : ""}
      data-from-lg={openFromLg || undefined}
      data-peeking={peek.peeking}
      data-variant={variant}
      data-side={side}
      data-slot="sidebar"
    >
      {/* This is what handles the sidebar gap on desktop. Its width and the sidebar's slide share Fumadocs'
          duration (--duration-slow) and easing, so the page widens as the sidebar leaves. They are ui's one layout
          transition (the layout-transition check allows this file): the page's width has to follow the sidebar. */}
      <div
        data-slot="sidebar-gap"
        className={cn(
          "relative w-(--sidebar-width) bg-transparent transition-[width] duration-(--duration-slow) ease-in-out in-data-sidebar-resizing:transition-none motion-reduce:transition-none",
          "group-data-[collapsible=offcanvas]:w-0 group-data-[from-lg]:max-lg:w-0",
          "group-data-[side=right]:rotate-180",
          variant === "floating" || variant === "inset"
            ? "group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon)",
        )}
      />
      {/* Collapsed, the sidebar floats off the window's edge, and the pointer at the edge or the keyboard in it shows it
          over the page (useSidebarPeek). */}
      {state === "collapsed" && (
        <div
          aria-hidden
          data-slot="sidebar-hot-zone"
          className={cn("fixed inset-y-0 z-30 w-4", side === "left" ? "left-0" : "right-0")}
          {...peek.hover}
        />
      )}
      <div
        ref={container}
        id={id}
        data-slot="sidebar-container"
        data-side={side}
        className={cn(
          "fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-[left,right,width,top,bottom] duration-(--duration-slow) ease-in-out in-data-sidebar-resizing:transition-none motion-reduce:transition-none data-[side=left]:left-0 data-[side=left]:group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)] data-[side=left]:group-data-[from-lg]:max-lg:left-[calc(var(--sidebar-width)*-1)] data-[side=right]:right-0 data-[side=right]:group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)] md:flex",
          "group-data-[collapsible=offcanvas]:inset-y-2 group-data-[collapsible=offcanvas]:h-auto group-data-[collapsible=offcanvas]:overflow-hidden group-data-[collapsible=offcanvas]:rounded-xl group-data-[collapsible=offcanvas]:border",
          // Collapsed to icons, the rail clips what's in it: a name or anything else wider than an icon (a header's
          // plain text, say) is cut at its edge rather than drawn over the page, where it covered the page's
          // SidebarTrigger and took its clicks.
          "group-data-[collapsible=icon]:overflow-hidden",
          "group-data-[peeking=true]:z-30 group-data-[peeking=true]:shadow-lg data-[side=left]:group-data-[peeking=true]:left-2 data-[side=right]:group-data-[peeking=true]:right-2",
          // Adjust the padding for floating and inset variants.
          variant === "floating" || variant === "inset"
            ? "p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=left]:border-r group-data-[side=left]:pl-(--safe-left) group-data-[side=right]:border-l",
          className,
        )}
        {...props}
        {...peek.hover}
        {...peek.focus}
      >
        <div
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          className="flex size-full flex-col bg-sidebar group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:shadow-sm group-data-[variant=floating]:ring-1 group-data-[variant=floating]:ring-sidebar-border"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function SidebarTrigger({ className, onClick, ...props }: React.ComponentProps<typeof Button>) {
  const { toggleSidebar, isMobile, open, openMobile, id } = useSidebar();
  const shown = isMobile ? openMobile : open;

  return (
    <Button
      data-sidebar="trigger"
      data-slot="sidebar-trigger"
      variant="ghost"
      size="icon-sm"
      className={cn(className)}
      aria-expanded={shown}
      aria-controls={id}
      onClick={(event) => {
        onClick?.(event);
        toggleSidebar();
      }}
      {...props}
    >
      <PanelLeftIcon />
      <span className="sr-only">{shown ? "Close sidebar" : "Open sidebar"}</span>
    </Button>
  );
}

// The desktop sidebar's collapse button, as Fumadocs' docs layout's: in the open sidebar it collapses it, and in the
// collapsed bar or the peeking sidebar it expands it. Focus follows to the button the change shows, as there, so the
// keyboard isn't left in a sidebar that slid away or on a bar that's gone.
function SidebarCollapseButton({ className, ...props }: React.ComponentProps<typeof Button>) {
  const { open, setOpen } = useSidebar();
  return (
    <Button
      data-slot="sidebar-collapse"
      variant="ghost"
      size="icon-sm"
      aria-label={open ? "Collapse sidebar" : "Expand sidebar"}
      aria-expanded={open}
      className={cn("text-muted-foreground", className)}
      onClick={(event) => {
        const hadFocus = document.activeElement === event.currentTarget;
        flushSync(() => setOpen(!open));
        if (hadFocus) focusCollapseButton(open ? "outside" : "inside");
      }}
      {...props}
    >
      <PanelLeftIcon />
    </Button>
  );
}

function focusCollapseButton(where: "inside" | "outside") {
  const buttons = document.querySelectorAll<HTMLElement>('[data-slot="sidebar-collapse"]');
  const inSidebar = (button: HTMLElement) => button.closest('[data-slot="sidebar"]') !== null;
  // checkVisibility skips a bar a page's own hides (as an app's header might); jsdom has none.
  [...buttons]
    .find(
      (button) =>
        inSidebar(button) === (where === "inside") && button.checkVisibility?.() !== false,
    )
    ?.focus();
}

function SidebarRail({ className, ...props }: React.ComponentProps<"div">) {
  const { isMobile, open } = useSidebar();
  const { widthRem, maxRem, handlers } = useSidebarResize();

  // The phone's sheet has no edge to drag, and the collapsed sidebar no width to set.
  if (isMobile || !open) return null;

  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable, draggable splitter: <hr> can't take the rail's children or gestures.
    <div
      data-sidebar="rail"
      data-slot="sidebar-rail"
      title="Drag to resize"
      role="separator"
      tabIndex={0}
      aria-label="Resize sidebar"
      aria-orientation="vertical"
      aria-valuemin={SIDEBAR_WIDTH_REM.min}
      aria-valuemax={maxRem}
      aria-valuenow={widthRem}
      {...handlers}
      className={cn(
        "absolute inset-y-0 z-20 hidden w-2 touch-none outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-[2px] after:-translate-x-1/2 hover:after:bg-sidebar-ring focus-visible:after:bg-sidebar-ring active:after:bg-sidebar-ring md:block pointer-coarse:w-4",
        "cursor-col-resize group-data-[side=left]:-right-1 group-data-[side=right]:-left-1 pointer-coarse:group-data-[side=left]:-right-2 pointer-coarse:group-data-[side=right]:-left-2",
        className,
      )}
      {...props}
    />
  );
}

function SidebarInset({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      data-slot="sidebar-inset"
      className={cn(
        "relative flex w-full flex-1 flex-col bg-background md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2",
        className,
      )}
      {...props}
    />
  );
}

function SidebarInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  return (
    <Input
      data-slot="sidebar-input"
      data-sidebar="input"
      className={cn("w-full bg-background shadow-none", className)}
      {...props}
    />
  );
}

function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  );
}

function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      data-sidebar="footer"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  );
}

function SidebarSeparator({ className, ...props }: React.ComponentProps<typeof Separator>) {
  return (
    <Separator
      data-slot="sidebar-separator"
      data-sidebar="separator"
      className={cn("mx-2 w-auto bg-sidebar-border", className)}
      {...props}
    />
  );
}

function SidebarContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      data-sidebar="content"
      className={cn(
        "no-scrollbar flex min-h-0 flex-1 flex-col gap-0 overflow-x-hidden overflow-y-auto overscroll-contain group-data-[collapsible=icon]:overflow-hidden",
        className,
      )}
      {...props}
    />
  );
}

function SidebarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn("relative flex w-full min-w-0 flex-col p-2", className)}
      {...props}
    />
  );
}

function SidebarGroupLabel({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";

  return (
    <Comp
      data-slot="sidebar-group-label"
      data-sidebar="group-label"
      className={cn(
        "flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground/70 ring-sidebar-ring outline-hidden transition-[margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

function SidebarGroupAction({
  className,
  asChild = false,
  haptics,
  children,
  ...props
}: React.ComponentProps<"button"> & { asChild?: boolean; haptics?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  const haptic = haptics !== false && (
    <Haptic key="haptic" kind="control" enabled={haptics} className="-inset-3 pointer-fine:inset-0" />
  );

  return (
    <Comp
      data-slot="sidebar-group-action"
      data-sidebar="group-action"
      className={cn(
        pressControl,
        // A rotate or translate given to it eases as before; a press's scale too.
        "transition-[transform,translate,scale,rotate]",
        "absolute top-3.5 right-3 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-sidebar-foreground ring-sidebar-ring outline-hidden group-data-[collapsible=icon]:hidden after:absolute after:-inset-3 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 pointer-fine:after:hidden [&>svg]:size-4 [&>svg]:shrink-0",
        className,
      )}
      {...props}
    >
      {!haptic ? (
        children
      ) : asChild ? (
        [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]
      ) : (
        <>
          {children}
          {haptic}
        </>
      )}
    </Comp>
  );
}

function SidebarGroupContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-group-content"
      data-sidebar="group-content"
      className={cn("w-full text-sm", className)}
      {...props}
    />
  );
}

function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn("flex w-full min-w-0 flex-col gap-0", className)}
      {...props}
    />
  );
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn("group/menu-item relative", className)}
      {...props}
    />
  );
}

const sidebarMenuButtonVariants = cva(
  [
    pressRow,
    // A finger's press transitions colour too, and the collapse to icons still transitions its size.
    "pointer-coarse:transition-[width,height,padding,color,background-color]",
    "peer/menu-button group/menu-button relative flex w-full items-center gap-2 overflow-hidden rounded-md p-2 pointer-coarse:min-h-11 text-left text-sm ring-sidebar-ring outline-hidden transition-[width,height,padding] group-has-data-[sidebar=menu-action]/menu-item:pr-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:font-medium data-active:text-sidebar-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate [&>span:has(+[data-haptic]:last-child)]:truncate",
  ],
  {
    variants: {
      variant: {
        default: "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        outline:
          "bg-background shadow-[0_0_0_1px_var(--sidebar-border)] hover:bg-sidebar-accent hover:text-sidebar-accent-foreground hover:shadow-[0_0_0_1px_var(--sidebar-accent)]",
      },
      size: {
        default: "h-8 text-sm",
        sm: "h-7 text-xs",
        lg: "h-12 text-sm group-data-[collapsible=icon]:p-0!",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function SidebarMenuButton({
  asChild = false,
  isActive = false,
  variant = "default",
  size = "default",
  tooltip,
  haptics,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  isActive?: boolean;
  tooltip?: string | React.ComponentProps<typeof TooltipContent>;
  haptics?: boolean;
} & VariantProps<typeof sidebarMenuButtonVariants>) {
  const Comp = asChild ? Slot.Root : "button";
  const { isMobile, state } = useSidebar();
  const haptic = haptics !== false && <Haptic key="haptic" kind="row" enabled={haptics} />;

  const button = (
    <Comp
      data-slot="sidebar-menu-button"
      data-sidebar="menu-button"
      data-size={size}
      data-active={isActive}
      // The current page is a link's; a button that renders itself has no page to be.
      aria-current={asChild && isActive ? "page" : undefined}
      className={cn(sidebarMenuButtonVariants({ variant, size }), className)}
      {...props}
    >
      {!haptic ? (
        children
      ) : asChild ? (
        [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]
      ) : (
        <>
          {children}
          {haptic}
        </>
      )}
    </Comp>
  );

  if (!tooltip) {
    return button;
  }

  if (typeof tooltip === "string") {
    tooltip = {
      children: tooltip,
    };
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent
        side="right"
        align="center"
        hidden={state !== "collapsed" || isMobile}
        {...tooltip}
      />
    </Tooltip>
  );
}

function SidebarMenuAction({
  className,
  asChild = false,
  showOnHover = false,
  haptics,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  asChild?: boolean;
  showOnHover?: boolean;
  haptics?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "button";
  const haptic = haptics !== false && (
    <Haptic key="haptic" kind="control" enabled={haptics} className="-inset-3 pointer-fine:inset-0" />
  );

  return (
    <Comp
      data-slot="sidebar-menu-action"
      data-sidebar="menu-action"
      className={cn(
        pressControl,
        // A rotate or translate given to it eases as before; a press's scale too.
        "transition-[transform,translate,scale,rotate]",
        "absolute top-1.5 right-1 flex aspect-square w-5 items-center justify-center rounded-md p-0 text-muted-foreground ring-sidebar-ring outline-hidden group-data-[collapsible=icon]:hidden peer-hover/menu-button:text-sidebar-accent-foreground peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 peer-data-[size=sm]/menu-button:top-1 pointer-coarse:top-1/2! pointer-coarse:-translate-y-1/2 after:absolute after:-inset-3 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 pointer-fine:after:hidden [&>svg]:size-4 [&>svg]:shrink-0",
        showOnHover &&
          "group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 peer-data-active/menu-button:text-sidebar-accent-foreground aria-expanded:opacity-100 md:pointer-fine:opacity-0",
        className,
      )}
      {...props}
    >
      {!haptic ? (
        children
      ) : asChild ? (
        [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]
      ) : (
        <>
          {children}
          {haptic}
        </>
      )}
    </Comp>
  );
}

function SidebarMenuBadge({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-menu-badge"
      data-sidebar="menu-badge"
      className={cn(
        "pointer-events-none absolute right-1 flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-xs font-medium text-sidebar-foreground tabular-nums select-none group-data-[collapsible=icon]:hidden peer-hover/menu-button:text-sidebar-accent-foreground peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 peer-data-[size=sm]/menu-button:top-1 peer-data-active/menu-button:text-sidebar-accent-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SidebarMenuSkeleton({
  className,
  showIcon = false,
  ...props
}: React.ComponentProps<"div"> & {
  showIcon?: boolean;
}) {
  // Random width between 50 to 90%.
  const [width] = React.useState(() => {
    return `${Math.floor(Math.random() * 40) + 50}%`;
  });

  return (
    <div
      data-slot="sidebar-menu-skeleton"
      data-sidebar="menu-skeleton"
      className={cn("flex h-8 items-center gap-2 rounded-md px-2", className)}
      {...props}
    >
      {showIcon && <Skeleton className="size-4 rounded-md" data-sidebar="menu-skeleton-icon" />}
      <Skeleton
        className="h-4 max-w-(--skeleton-width) flex-1"
        data-sidebar="menu-skeleton-text"
        style={
          {
            "--skeleton-width": width,
          } as React.CSSProperties
        }
      />
    </div>
  );
}

function SidebarMenuSub({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="sidebar-menu-sub"
      data-sidebar="menu-sub"
      className={cn(
        "mx-3.5 flex min-w-0 translate-x-px flex-col gap-1 border-l border-sidebar-border px-2.5 py-0.5 group-data-[collapsible=icon]:hidden",
        className,
      )}
      {...props}
    />
  );
}

function SidebarMenuSubItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="sidebar-menu-sub-item"
      data-sidebar="menu-sub-item"
      className={cn("group/menu-sub-item relative", className)}
      {...props}
    />
  );
}

function SidebarMenuSubButton({
  asChild = false,
  size = "md",
  isActive = false,
  haptics,
  className,
  children,
  ...props
}: React.ComponentProps<"a"> & {
  asChild?: boolean;
  size?: "sm" | "md";
  isActive?: boolean;
  haptics?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "a";
  const haptic = haptics !== false && <Haptic key="haptic" kind="row" enabled={haptics} />;

  return (
    <Comp
      data-slot="sidebar-menu-sub-button"
      data-sidebar="menu-sub-button"
      data-size={size}
      data-active={isActive}
      className={cn(
        pressRow,
        "relative flex h-7 min-w-0 -translate-x-px items-center gap-2 overflow-hidden rounded-md px-2 text-sidebar-foreground ring-sidebar-ring outline-hidden group-data-[collapsible=icon]:hidden hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[size=md]:text-sm data-[size=sm]:text-xs data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground [&>span:last-child]:truncate [&>span:has(+[data-haptic]:last-child)]:truncate [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-sidebar-accent-foreground",
        className,
      )}
      {...props}
    >
      {!haptic ? (
        children
      ) : asChild ? (
        [<Slot.Slottable key="children">{children}</Slot.Slottable>, haptic]
      ) : (
        <>
          {children}
          {haptic}
        </>
      )}
    </Comp>
  );
}

export {
  Sidebar,
  SidebarCollapseButton,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarContext,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
};
