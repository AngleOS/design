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
 * above both, and a reader at the end when the keyboard opens stays at the end.
 */
function KeyboardFrameBody({ className, ref, onScroll, ...props }: React.ComponentProps<"div">) {
  const keyboard = useKeyboard();
  const body = React.useRef<HTMLDivElement | null>(null);
  const atEnd = React.useRef(true);
  const setRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      body.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );

  // The footer moved up over the body's end (the keyboard's height or Safari's pan changed): a reader who was at the
  // end follows it there.
  React.useLayoutEffect(() => {
    const node = body.current;
    if (!node || !atEnd.current) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    node.scrollTo({ top: node.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [keyboard.inset, keyboard.visibleTop, keyboard.visibleHeight]);

  return (
    <div
      ref={setRef}
      data-slot="keyboard-frame-body"
      onScroll={(event) => {
        const node = event.currentTarget;
        atEnd.current = node.scrollHeight - node.scrollTop - node.clientHeight <= AT_END_PX;
        onScroll?.(event);
      }}
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        "pb-[calc(var(--keyboard-inset,0px)+var(--visible-top,0px))] scroll-pb-[calc(var(--keyboard-inset,0px)+var(--visible-top,0px)+1rem)]",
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
        // Safari's pan is undone at once (`bottom`, no transition, as the frame follows it); the keyboard's height is
        // a translate that glides (keyboard-follow).
        "relative bottom-(--visible-top,0px) shrink-0 -translate-y-(--keyboard-inset,0px) keyboard-follow pb-(--sheet-safe-bottom,var(--safe-bottom))",
        className,
      )}
      {...props}
    />
  );
}

export { KeyboardFrame, KeyboardFrameBody, KeyboardFrameFooter };
