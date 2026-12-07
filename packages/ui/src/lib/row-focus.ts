"use client";

import { type FocusEvent, useLayoutEffect, useRef } from "react";

const row = "li, [role=listitem]";
const list = "ul, ol, [role=list]";

/**
 * Where focus goes when the list's row that holds element leaves, as it does once deleted: the next row, else the one
 * before, else the heading over the list, rather than the top of the page. A button outside any row that goes, or is
 * disabled, as one that empties the list is, leaves it to the heading. Read while the element is there; the function
 * returned focuses the first of them still there.
 */
export function focusAfterRow(element: Element): () => void {
  const leaving = element.closest(row);
  const from = leaving?.closest(list) ?? element;
  const targets = [leaving?.nextElementSibling, leaving?.previousElementSibling, headingOver(from)];
  return () => {
    const target = targets.find((t) => t?.isConnected);
    if (!(target instanceof HTMLElement)) return;
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus();
  };
}

function headingOver(element: Element): Element | undefined {
  for (let area = element.parentElement; area; area = area.parentElement) {
    const before = [...area.querySelectorAll("h1, h2, h3")].filter(
      (h) => h.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    if (before.length > 0) return before.at(-1);
  }
}

/**
 * What to spread on an element, given active, that moves the focus on by focusAfterRow when it goes with the focus on
 * it. It counts as on it until something else takes it: a button disabled as it deletes its row loses it first.
 */
export function useFocusAfterRow<T extends HTMLElement>(active = true) {
  const ref = useRef<T>(null);
  const focused = useRef(false);
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (!active || !element || !focused.current) return;
      const focus = focusAfterRow(element);
      setTimeout(() => {
        if (!document.activeElement || document.activeElement === document.body) focus();
      });
    };
  }, [active]);
  return {
    ref,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: (event: FocusEvent) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
        focused.current = false;
    },
  };
}
