"use client";

import * as React from "react";
import { useKeyboard, useKeyboardEngine } from "../hooks/use-keyboard.js";
import { cn } from "../lib/utils.js";

// The reader is within this of the end of the body: still reading the latest, so it follows what arrives.
const AT_END_PX = 24;

/**
 * A screen whose footer stays on the keyboard: a chat with its composer, a reply box, a form with its action bar. It
 * fills what the keyboard leaves of the screen and keeps there while Safari pans the page, so its header stays in
 * view and nothing scrolls the page back. Lay it out as `KeyboardFrame` > (a header, `KeyboardFrameBody`,
 * `KeyboardFrameFooter`).
 */
function KeyboardFrame({ className, ...props }: React.ComponentProps<"div">) {
  useKeyboardEngine();
  return (
    <div
      data-slot="keyboard-frame"
      className={cn(
        // Pinned to where Safari has panned the page, frame by frame as it pans (no transition).
        "fixed inset-x-0 top-0 flex h-full flex-col overflow-hidden translate-y-(--visible-top,0px)",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The frame's scrolling middle. Its end stays clear of the footer and the keyboard, a field inside it is revealed
 * above both, and a reader at the end stays at the end when the keyboard opens or the content grows (a message
 * arrives).
 */
function KeyboardFrameBody({ className, ref, onScroll, ...props }: React.ComponentProps<"div">) {
  const keyboard = useKeyboard();
  const body = React.useRef<HTMLDivElement | null>(null);
  // Whether the reader is at the end. Only the reader's own scroll up clears it: a glide to the end only moves down,
  // so one still under way when the keyboard or the content changes again can't leave the reader short of the end.
  const atEnd = React.useRef(true);
  const lastTop = React.useRef(0);
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      body.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );

  const follow = React.useCallback(() => {
    const node = body.current;
    if (!node || !atEnd.current) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    node.scrollTo?.({ top: node.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, []);

  // The footer moved up over the body's end (the keyboard's height or Safari's pan changed): each change is a
  // reason to follow.
  React.useLayoutEffect(follow, [follow, keyboard.inset, keyboard.visibleTop, keyboard.visibleHeight]);

  // The content grew or changed size (a message arrived, an image loaded), or the body itself shrank (a growing
  // composer inside KeyboardFrameFooter took height): keep a reader at the end above the footer.
  React.useEffect(() => {
    const node = body.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const sizes = new ResizeObserver(follow);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(node);
      for (const child of node.children) sizes.observe(child);
    };
    watch();
    const children = new MutationObserver(() => {
      watch();
      follow();
    });
    children.observe(node, { childList: true });
    return () => {
      sizes.disconnect();
      children.disconnect();
    };
  }, [follow]);

  return (
    <div
      ref={setRef}
      data-slot="keyboard-frame-body"
      onScroll={(event) => {
        const node = event.currentTarget;
        if (node.scrollHeight - node.scrollTop - node.clientHeight <= AT_END_PX) atEnd.current = true;
        else if (node.scrollTop < lastTop.current) atEnd.current = false;
        lastTop.current = node.scrollTop;
        onScroll?.(event);
      }}
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        // Keyboard clearance sits inside the scroll content (::after) rather than as padding-bottom on the flex item:
        // flexbox cannot shrink a box below its own padding, which would otherwise overflow KeyboardFrame and push a
        // growing composer under the keyboard on compact phones.
        "scroll-pb-[calc(var(--keyboard-inset,0px)+var(--visible-top,0px)+1rem)] after:pointer-events-none after:block after:h-[calc(var(--keyboard-inset,0px)+var(--visible-top,0px))] after:shrink-0 after:content-['']",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The frame's footer, on top of the keyboard: it rises with the keyboard on the keyboard's own curve, and its
 * home-indicator padding eases away in the same movement.
 */
function KeyboardFrameFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="keyboard-frame-footer"
      className={cn(
        // Inside the frame (which translates by --visible-top), the keyboard's total rise from the frame's bottom is
        // --keyboard-inset + --visible-top. Keeping both in one translate makes Safari's pan invariant (zero lag or
        // overlap as --visible-top and --keyboard-inset trade pixels), while opening/closing glides via keyboard-follow.
        "relative z-10 shrink-0 -translate-y-[calc(var(--keyboard-inset,0px)+var(--visible-top,0px))] keyboard-follow pb-(--sheet-safe-bottom,var(--safe-bottom))",
        className,
      )}
      {...props}
    />
  );
}

export { KeyboardFrame, KeyboardFrameBody, KeyboardFrameFooter };
