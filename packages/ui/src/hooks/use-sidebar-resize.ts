"use client";

import * as React from "react";
import {
  clampSidebarWidth,
  maxSidebarWidth,
  SIDEBAR_WIDTH_REM,
  saveSidebarWidth,
  showSidebarWidth,
  storedSidebarWidth,
} from "../lib/sidebar.js";

// Under this a press is a click, so a hand that shakes a little doesn't resize the sidebar.
const dragThresholdPx = 3;
const keyStepRem = 1;

type Drag = { startX: number; startY: number; startWidth: number; growsRight: boolean; moved: boolean };

function rootFontPx(): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

function growsRightward(element: Element): boolean {
  return element.closest("[data-side]")?.getAttribute("data-side") !== "right";
}

function markResizing(resizing: boolean) {
  if (resizing) document.documentElement.dataset.sidebarResizing = "";
  else delete document.documentElement.dataset.sidebarResizing;
}

// The open sidebar's rail: drag or arrow keys set the width and a double-click resets it. Collapsing is the sidebar's
// button's, as on Fumadocs' docs layout. The width stays out of the sidebar's context, so a drag re-renders the rail and not
// the sidebar's contents.
export function useSidebarResize() {
  const [stored, setStored] = React.useState(SIDEBAR_WIDTH_REM.default);
  const [maxRem, setMaxRem] = React.useState(SIDEBAR_WIDTH_REM.max);
  const drag = React.useRef<Drag | null>(null);

  React.useEffect(() => {
    setStored(storedSidebarWidth());
    const measure = () => setMaxRem(maxSidebarWidth(window.innerWidth, rootFontPx()));
    measure();
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("resize", measure);
      markResizing(false);
    };
  }, []);

  const widthNow = Math.min(stored, maxRem);

  const show = (rem: number) => {
    const next = clampSidebarWidth(rem, maxSidebarWidth(window.innerWidth, rootFontPx()));
    showSidebarWidth(next);
    setStored(next);
    return next;
  };

  const showDragged = (current: Drag, clientX: number) => {
    const dx = clientX - current.startX;
    return show(current.startWidth + (current.growsRight ? dx : -dx) / rootFontPx());
  };

  const endDrag = () => {
    drag.current = null;
    markResizing(false);
  };

  const handlers: Pick<
    React.ComponentProps<"div">,
    | "onPointerDown"
    | "onPointerMove"
    | "onPointerUp"
    | "onPointerCancel"
    | "onDoubleClick"
    | "onKeyDown"
  > = {
    onPointerDown(event) {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = {
        startX: event.clientX,
        startY: event.clientY,
        startWidth: widthNow,
        growsRight: growsRightward(event.currentTarget),
        moved: false,
      };
    },
    onPointerMove(event) {
      const current = drag.current;
      if (!current) return;
      // A pointerup can go missing, as when a context menu opens: the drag mustn't follow a pointer nothing holds.
      if (event.buttons === 0) {
        if (current.moved) saveSidebarWidth(widthNow);
        endDrag();
        return;
      }
      const travel = Math.max(
        Math.abs(event.clientX - current.startX),
        Math.abs(event.clientY - current.startY),
      );
      if (!current.moved && travel < dragThresholdPx) return;
      current.moved = true;
      markResizing(true);
      showDragged(current, event.clientX);
    },
    onPointerUp(event) {
      const current = drag.current;
      if (!current) return;
      if (current.moved) saveSidebarWidth(showDragged(current, event.clientX));
      endDrag();
    },
    onPointerCancel() {
      if (drag.current?.moved) show(drag.current.startWidth);
      endDrag();
    },
    onDoubleClick() {
      saveSidebarWidth(show(SIDEBAR_WIDTH_REM.default));
    },
    onKeyDown(event) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const rightward = event.key === "ArrowRight";
      const grows = rightward === growsRightward(event.currentTarget);
      saveSidebarWidth(show(widthNow + (grows ? keyStepRem : -keyStepRem)));
    },
  };

  return { widthRem: widthNow, maxRem, handlers };
}
