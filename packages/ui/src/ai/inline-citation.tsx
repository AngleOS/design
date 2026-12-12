"use client";

import { ExternalLink, Globe } from "lucide-react";
import { type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Button } from "../components/button.js";
import { Haptic } from "../components/haptic.js";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "../components/popover.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";

// A chip in a reply's text naming the source a claim comes from. A web page's chip links to it, and can open a card
// saying what the page is; a file passage's opens a card with the passage. A file's card opens on a tap rather than
// on hover, which touch screens don't have.

const chip = cn(
  pressRow,
  "not-prose relative mx-0.5 inline-flex max-w-48 items-center gap-1 rounded-full bg-muted px-2 align-baseline text-xs text-muted-foreground no-underline transition-colors duration-150 ease-out outline-none hover:bg-accent hover:text-accent-foreground press:bg-accent press:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
);

// label is the chip's accessible name, which says which numbered source it is, as its text alone doesn't.
export function InlineCitationLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <a href={href} title={href} aria-label={label} target="_blank" rel="noopener noreferrer nofollow" className={chip}>
      {children}
      <Haptic kind="row" />
    </a>
  );
}

// A moment's wait before a hovered chip opens its card, so a pointer passing over the text doesn't flash cards, and
// before a card closes, so the pointer can cross the gap from the chip to it.
const openDelayMs = 300;
const closeDelayMs = 200;

// A web page's chip whose card shows the page's title, site and snippet. With a mouse the card opens on hover or
// focus and a click opens the page, as a link does; on a touch screen a tap opens the card instead, so the reader can
// check a source without leaving the page. The card shows no favicon or preview, which would tell the site, or a
// favicon service, that the user read the page.
export function InlineCitationPageCard({
  href,
  label,
  site,
  title,
  snippet,
}: {
  href: string;
  label: string;
  site: string;
  title: string;
  snippet: string;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tapped = useRef(false);
  const cardId = useId();
  useEffect(() => () => clearTimeout(timer.current), []);
  const setOpenSoon = (next: boolean, delayMs: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), delayMs);
  };
  const byMouse = (event: PointerEvent) => event.pointerType === "mouse";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <a
          href={href}
          aria-label={label}
          aria-describedby={open ? cardId : undefined}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className={chip}
          onPointerDown={(event) => {
            tapped.current = !byMouse(event);
          }}
          onPointerEnter={(event) => byMouse(event) && setOpenSoon(true, openDelayMs)}
          onPointerLeave={(event) => byMouse(event) && setOpenSoon(false, closeDelayMs)}
          onFocus={() => setOpen(true)}
          onClick={(event) => {
            if (!tapped.current) return;
            tapped.current = false;
            event.preventDefault();
            setOpen(true);
          }}
        >
          <span className="truncate">{site}</span>
          <Haptic kind="row" />
        </a>
      </PopoverAnchor>
      <PopoverContent
        id={cardId}
        aria-label={title}
        className="w-80"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onPointerEnter={(event) => byMouse(event) && clearTimeout(timer.current)}
        onPointerLeave={(event) => byMouse(event) && setOpenSoon(false, closeDelayMs)}
      >
        <div className="min-w-0">
          <p className="line-clamp-2 font-medium">{title}</p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Globe aria-hidden className="size-3 shrink-0" />
            <span className="truncate">{site}</span>
          </p>
        </div>
        {snippet && <p className="line-clamp-3 text-muted-foreground">{snippet}</p>}
        <Button variant="outline" size="sm" asChild className="self-start">
          <a href={href} target="_blank" rel="noopener noreferrer nofollow">
            <ExternalLink aria-hidden />
            Open page
          </a>
        </Button>
      </PopoverContent>
    </Popover>
  );
}

export function InlineCitationCard({ children }: { children: ReactNode }) {
  return <Popover>{children}</Popover>;
}

export function InlineCitationCardTrigger({ label, children }: { label: string; children: ReactNode }) {
  return (
    <PopoverTrigger asChild>
      <button type="button" data-citation aria-label={label} className={chip}>
        {children}
        <Haptic kind="row" />
      </button>
    </PopoverTrigger>
  );
}

export function InlineCitationCardBody({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PopoverContent aria-label={title} className="w-80">
      {children}
    </PopoverContent>
  );
}

export function InlineCitationSource({ title, description }: { title: string; description: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{title}</p>
      <p className="text-muted-foreground first-letter:uppercase">{description}</p>
    </div>
  );
}

export function InlineCitationQuote({ children }: { children: string }) {
  return <blockquote className="max-h-60 overflow-y-auto border-l-2 pl-3 whitespace-pre-wrap">{children}</blockquote>;
}
