"use client";

import * as React from "react";

// Fumadocs' DocsLayout (@fumadocs/base-ui components/sidebar/base.tsx): the collapsed sidebar shows at once when the
// pointer reaches the window's edge, and hides at once when it leaves far from either edge, or after a pause near
// one, where a pointer heading back for it is likely.
const nearEdgePx = 100;
const nearEdgeCloseMs = 500;

type PeekHandlers = Pick<React.ComponentProps<"div">, "onPointerEnter" | "onPointerLeave">;

// While the sidebar is collapsed: pointer handlers for the edge's hot zone and the sidebar, and focus handlers that
// show it while the keyboard is in it. A click inside doesn't keep it: a mouse's focus isn't :focus-visible.
export function useSidebarPeek(open: boolean, sidebar: React.RefObject<HTMLElement | null>) {
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const closing = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  const [wasOpen, setWasOpen] = React.useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setHovered(false);
    setFocused(false);
  }
  React.useEffect(() => () => clearTimeout(closing.current), []);

  // A touch has no hover.
  const ignored = (event: React.PointerEvent) => open || event.pointerType === "touch";
  // The sidebar sliding under a still pointer as it collapses must not bring it back, but every leave counts, and an
  // enter mid-slide still keeps it: a pointer that crossed the edge and moved on, or into the sidebar, within the slide
  // would otherwise leave it out, or hide it under the pointer (angle-ai#5933).
  const sliding = () => (sidebar.current?.getAnimations?.().length ?? 0) > 0;

  const hover: PeekHandlers = {
    onPointerEnter(event) {
      if (ignored(event)) return;
      clearTimeout(closing.current);
      if (!sliding()) setHovered(true);
    },
    onPointerLeave(event) {
      if (ignored(event)) return;
      clearTimeout(closing.current);
      const fromEdge = Math.min(event.clientX, window.innerWidth - event.clientX);
      closing.current = setTimeout(
        () => setHovered(false),
        fromEdge > nearEdgePx ? 0 : nearEdgeCloseMs,
      );
    },
  };

  const focus: Pick<React.ComponentProps<"div">, "onFocus" | "onBlur"> = {
    onFocus(event) {
      if (!open && event.target.matches(":focus-visible")) setFocused(true);
    },
    onBlur(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    },
  };

  return { peeking: !open && (hovered || focused), hover, focus };
}
