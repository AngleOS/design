"use client";

import { useEffect, useRef } from "react";

type AutoFocusHandlers = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

// A dialog hands focus back as it closes to what had it when it opened. One opened from code rather than its own
// trigger often finds that gone: a menu's item, or an action sheet's row, closes with its menu as the dialog opens, and
// focus would drop to the page. So the dialog keeps the way back: that element, then the button that opened the menu or
// sheet it was in, and so on up, and focuses the first of them still on the page. Only focus that was lost goes back:
// what an action in the dialog opened as it closed keeps it. A caller's handler that prevents the default, as a sheet
// a gesture opened does, keeps focus where it is.
export function useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus }: AutoFocusHandlers) {
  const openers = useRef<HTMLElement[]>([]);
  useEffect(watchFocus, []);
  return {
    onOpenAutoFocus(event: Event) {
      openers.current = openersNow();
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus(event: Event) {
      onCloseAutoFocus?.(event);
      const opener = openers.current.find((element) => element.isConnected);
      openers.current = [];
      if (event.defaultPrevented || !opener || focusMovedOn()) return;
      event.preventDefault();
      opener.focus();
    },
  };
}

// The dialog's content has left the page by now, so focus still in it fell to the body.
function focusMovedOn(): boolean {
  const focused = document.activeElement;
  return focused !== null && focused !== document.body;
}

// The way back is kept as focus moves, while what holds the focused element is still open: the dialog opens as its
// menu or sheet closes, and a closed sheet's button no longer names it (Radix sets aria-controls only while it is
// open), so by then the way back from a sheet's row stops at the row. Without animations the menu has left the page
// by then too, its focused item with it, and the dialog finds focus on the body.
let lastOpeners: HTMLElement[] = [];
let watching = false;

function watchFocus() {
  if (watching) return;
  watching = true;
  document.addEventListener("focusin", (event) => {
    lastOpeners = openersOf(event.target);
  });
}

function openersNow(): HTMLElement[] {
  const focused = document.activeElement;
  if (focused && focused !== document.body) {
    return lastOpeners[0] === focused ? lastOpeners : openersOf(focused);
  }
  // What had focus last is still there: it was blurred, as by a click on a trigger, which Safari doesn't focus.
  return lastOpeners[0]?.isConnected ? [] : lastOpeners;
}

function openersOf(element: EventTarget | null): HTMLElement[] {
  const chain: HTMLElement[] = [];
  let current = element;
  while (current instanceof HTMLElement && current !== document.body && !chain.includes(current)) {
    chain.push(current);
    current = openerOf(current.closest('[role="menu"], [role="dialog"], [role="alertdialog"]'));
  }
  return chain;
}

// A Radix menu is labelled by its trigger; a Radix dialog's trigger controls it.
function openerOf(container: Element | null): Element | null {
  if (!container) return null;
  const labelledBy = container.getAttribute("aria-labelledby");
  if (container.getAttribute("role") === "menu" && labelledBy) {
    return document.getElementById(labelledBy);
  }
  if (!container.id) return null;
  const controls = document.querySelectorAll("[aria-controls]");
  return [...controls].find((el) => el.getAttribute("aria-controls") === container.id) ?? null;
}
