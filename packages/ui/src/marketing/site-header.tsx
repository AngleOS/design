"use client";

import { MenuIcon, XIcon } from "lucide-react";
import * as React from "react";
import { Button } from "../components/button.js";
import { Haptic } from "../components/haptic.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { observeHeaderOverHero } from "./over-hero.js";
import { type ContainerWidth, containerWidthClass, type LinkComponent, linkProps, type NavLink } from "./types.js";

export interface SiteHeaderProps extends React.ComponentProps<"header"> {
  /** Brand mark or lockup rendered on the start edge (slot; never hardcoded to a brand). */
  brand: React.ReactNode;
  /** Destination for the brand link; pass `null` if `brand` already renders its own link. */
  brandHref?: string | null;
  /** Optional accessible label for the brand link when `brand` is a decorative icon without its own text/label. */
  brandLabel?: string;
  /** Primary navigation links: inline from `md` up, in the menu sheet below it. */
  links?: readonly NavLink[];
  /** Accessible label for the primary `<nav>`. */
  navLabel?: string;
  /** Accessible name of the menu button shown below `md`, and of the sheet's `<nav>` (landmark names must differ). */
  menuLabel?: string;
  /**
   * Small trailing controls (theme toggle, sign-in link): between the nav and `primaryAction` from `md` up, right beside
   * the menu button on phones, never inside the menu. Give icon buttons `size="icon"`, the menu button's size (44 px on
   * a touch screen).
   */
  actions?: React.ReactNode;
  /** The one main action (a CTA button): last in the bar from `md` up, before `actions` and the menu button below it. */
  primaryAction?: React.ReactNode;
  /** Stick to the top of the viewport with a translucent backdrop. */
  sticky?: boolean;
  /**
   * Pair a sticky header with an inverse (dark) hero band on light pages: renders in `.dark` matching the hero at
   * `scrollY = 0` (`data-over-hero="top"`), switches to frosted blur while scrolling through the hero, and drops `.dark`
   * once scrolled past it. Static sites without React hydration can call `observeHeaderOverHero(header)` from a small
   * client script.
   */
  overHero?: boolean;
  /** Selector for the hero band tracked by `overHero` (defaults to `[data-hero]` or the section wrapping `Hero`). */
  heroSelector?: string;
  /** Show a bottom border separating the header from page content. */
  bordered?: boolean;
  /** Maximum inner width of the header row. */
  maxWidth?: ContainerWidth;
  /** Optional router link component (defaults to `<a>`). */
  linkComponent?: LinkComponent;
}

const focusRing =
  "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/**
 * A site's top bar. From `md` up the links sit inline; below it a menu button opens them in a sheet from the right.
 *
 * The sheet is a native `popover`, so it opens, closes on Escape or a tap outside, and returns focus to the button
 * with no JavaScript: a static render (an Astro page with no client directive) works as is. Once hydrated it also
 * traps focus, moves focus to the first link, closes when a link is followed (same-page `#` links included) or the
 * window widens to `md`, and reports `aria-expanded`.
 */
export function SiteHeader({
  brand,
  brandHref = "/",
  brandLabel,
  links = [],
  navLabel = "Main",
  menuLabel = "Menu",
  actions,
  primaryAction,
  sticky = false,
  overHero = false,
  heroSelector,
  bordered = false,
  maxWidth = "5xl",
  linkComponent: Link = "a",
  className,
  ref,
  ...props
}: SiteHeaderProps) {
  // useId's "_R_0_" doesn't start with a letter, which strict HTML validators (html-validate's valid-id) reject.
  const menuId = `site-header-menu${React.useId()}`;
  const headerRef = React.useRef<HTMLElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLElement>(null);
  // Unknown until hydrated: a static render leaves aria-expanded to the browser, which derives it from popovertarget.
  const [open, setOpen] = React.useState<boolean>();
  const hasMenu = links.length > 0;

  const setHeaderRef = (node: HTMLElement | null) => {
    headerRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };

  React.useEffect(() => {
    if (!overHero) return;
    return observeHeaderOverHero(headerRef.current, { selector: heroSelector });
  }, [overHero, heroSelector]);

  React.useEffect(() => {
    const menu = menuRef.current;
    if (!menu || typeof menu.hidePopover !== "function") return;
    const isOpen = () => menu.matches(":popover-open");
    const close = () => {
      if (isOpen()) menu.hidePopover();
    };
    setOpen(isOpen());

    const onToggle = (event: Event) => {
      const opened = (event as ToggleEvent).newState === "open";
      setOpen(opened);
      if (opened) {
        menu.querySelector<HTMLElement>("a[href]")?.focus();
      } else if (menu.contains(document.activeElement) || document.activeElement === document.body) {
        buttonRef.current?.focus({ preventScroll: true });
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...menu.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")];
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    // A followed link closes the sheet; the browser carries on to its href, so a same-page anchor still scrolls.
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest("a[href]")) close();
    };
    const wide = window.matchMedia("(min-width: 48rem)");
    const onWiden = () => {
      if (wide.matches) close();
    };

    menu.addEventListener("toggle", onToggle);
    menu.addEventListener("keydown", onKeyDown);
    menu.addEventListener("click", onClick);
    wide.addEventListener("change", onWiden);
    return () => {
      menu.removeEventListener("toggle", onToggle);
      menu.removeEventListener("keydown", onKeyDown);
      menu.removeEventListener("click", onClick);
      wide.removeEventListener("change", onWiden);
    };
    // hasMenu: the sheet mounts only once there are links, which may arrive after the first render.
  }, [hasMenu]);

  return (
    <header
      ref={setHeaderRef}
      data-slot="site-header"
      data-over-hero={overHero ? "top" : undefined}
      className={cn(
        "w-full",
        sticky && "sticky top-0 z-40 bg-background/85 backdrop-blur-md",
        (sticky || bordered) && "border-b border-border",
        overHero &&
          "dark transition-colors duration-(--duration-base) data-[over-hero=top]:border-b-transparent data-[over-hero=top]:bg-background data-[over-hero=top]:backdrop-blur-none",
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          "mx-auto flex w-full items-center justify-between gap-x-4 px-4 py-2 md:gap-x-8 md:py-4",
          containerWidthClass[maxWidth],
        )}
      >
        <div data-slot="site-header-brand" className="flex min-w-0 shrink-0 items-center">
          {brandHref === null ? (
            brand
          ) : (
            <Link href={brandHref} aria-label={brandLabel} className={cn("inline-flex items-center", focusRing)}>
              {brand}
            </Link>
          )}
        </div>
        {hasMenu && (
          <nav
            data-slot="site-header-nav"
            aria-label={navLabel}
            className="hidden flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground md:flex"
          >
            {links.map((link) => (
              <Link
                key={link.href}
                {...linkProps(link)}
                className={cn(
                  "transition-colors hover:text-foreground",
                  link.current && "font-medium text-foreground",
                  focusRing,
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        )}
        {(hasMenu || actions || primaryAction) && (
          <div
            data-slot="site-header-end"
            className={cn("flex items-center gap-2", !actions && !primaryAction && "md:hidden")}
          >
            {actions && (
              <div data-slot="site-header-actions" className="flex items-center gap-2">
                {actions}
              </div>
            )}
            {/* Below md it moves ahead of the actions, so a theme toggle and the menu button sit together (design#83).
                The DOM keeps the md-up order, where keyboard users are. */}
            {primaryAction && (
              <div data-slot="site-header-primary-action" className="flex items-center max-md:order-first">
                {primaryAction}
              </div>
            )}
            {hasMenu && (
              <Button
                ref={buttonRef}
                data-slot="site-header-menu-button"
                type="button"
                variant="ghost"
                size="icon"
                className="md:hidden"
                popoverTarget={menuId}
                aria-controls={menuId}
                aria-expanded={open}
                aria-label={menuLabel}
              >
                <MenuIcon />
              </Button>
            )}
          </div>
        )}
      </div>
      {hasMenu && (
        <nav
          ref={menuRef}
          id={menuId}
          popover="auto"
          data-slot="site-header-menu"
          aria-label={menuLabel}
          className={cn(
            // The UA's popover box is a centred, bordered card; this makes it a full-height sheet on the end edge.
            "inset-y-0 right-0 left-auto m-0 h-dvh w-[min(20rem,85vw)] flex-col gap-2 overflow-y-auto overscroll-contain border-0 border-l border-border bg-popover p-0 text-popover-foreground shadow-lg open:max-md:flex md:hidden",
            "pt-(--safe-top) pr-(--safe-right) pb-(--safe-bottom)",
            "backdrop:bg-foreground/40 dark:backdrop:bg-background/60",
            "translate-x-full transition-[translate,display,overlay] transition-discrete duration-200 ease-out open:translate-x-0 starting:open:translate-x-full motion-reduce:transition-none",
          )}
        >
          <div className="flex justify-end px-4 py-2">
            <Button
              data-slot="site-header-menu-close"
              type="button"
              variant="ghost"
              size="icon"
              popoverTarget={menuId}
              popoverTargetAction="hide"
              aria-label="Close menu"
            >
              <XIcon />
            </Button>
          </div>
          <ul className="flex flex-col gap-1 px-3 pb-6">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  {...linkProps(link)}
                  className={cn(
                    pressRow,
                    "relative flex min-h-11 items-center rounded-md px-3 text-base text-muted-foreground transition-colors hover:bg-muted hover:text-foreground press:bg-muted press:text-foreground",
                    link.current && "bg-muted font-medium text-foreground",
                    "outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  )}
                >
                  {link.label}
                  <Haptic kind="row" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
