"use client";

import * as React from "react";
import { pageTransitionTypes } from "../lib/page-transition.js";

// The View Transition Class for each type, styled in styles.css (::view-transition-old(.page-forward) and the rest).
// Any other Transition (a filter, a tab, a Suspense reveal) leaves the page still: "none" is React's off switch.
const classes = {
  [pageTransitionTypes.forward]: "page-forward",
  [pageTransitionTypes.back]: "page-back",
  default: "none",
};

// Undefined on React before 19.3, where the page just changes.
const ViewTransition: typeof React.ViewTransition | undefined = React.ViewTransition;

/**
 * The part of the app that changes with the route: wrap the page, inside the frame that stays (the sidebar, the top
 * bar). A Transition started by startPageTransition, or by a router given `pageTransitionTypes`, slides it: forward
 * moves the old page out to the start and the new one in from the end, back the other way, each fading through so
 * neither page's text shows over the other's. Under prefers-reduced-motion it only fades. Key it by the route when
 * each page should mount fresh; unkeyed, the page's content changing in place slides the same way.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  if (!ViewTransition) return children;
  return (
    <ViewTransition default="none" enter={classes} exit={classes} update={classes}>
      {children}
    </ViewTransition>
  );
}
