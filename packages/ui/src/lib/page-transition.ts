// Page transitions (design#142): a route change in an app slides its page forward or back, as a native navigation
// stack pushes and pops. React 19.3's <ViewTransition> animates it (PageTransition, src/components/page-transition.tsx)
// when the update that changes the page runs in a Transition carrying one of these types. Outside a client module, so a
// server component can pass the types to a router's link.
import * as React from "react";

export type PageTransitionDirection = "forward" | "back";

/** The Transition Types PageTransition animates: `forward` pushes a page, `back` pops one. Anything else doesn't. */
export const pageTransitionTypes = { forward: "page-forward", back: "page-back" } as const satisfies Record<
  PageTransitionDirection,
  string
>;

// React before 19.3 has neither export, and Node's ESM loader rejects a named import that a CommonJS module lacks.
const addTransitionType: ((type: string) => void) | undefined = React.addTransitionType;

/**
 * Runs `update` (the router's push, or the state that picks the page) in a Transition that slides the page in
 * `direction`; `null` changes the page without a slide. A browser without View Transitions, or React before 19.3,
 * changes it at once.
 *
 *   startPageTransition("forward", () => router.push(`/chats/${id}`));
 */
export function startPageTransition(
  direction: PageTransitionDirection | null,
  update: () => void | Promise<void>,
): void {
  React.startTransition(() => {
    if (direction && addTransitionType) addTransitionType(pageTransitionTypes[direction]);
    return update();
  });
}

/** The parts of a Navigation API `navigate` event (or one like it) that tell the direction. */
export type NavigationLike = Pick<NavigateEvent, "navigationType" | "hasUAVisualTransition"> & {
  destination: Pick<NavigationDestination, "index">;
};

/**
 * Which way a Navigation API `navigate` event moves through the app, for a router that intercepts it: a push goes
 * forward, a traverse goes back or forward by the history index. `null`, so no slide, for a replace or a reload, and
 * whenever the browser has already animated the navigation itself (`hasUAVisualTransition`: iOS Safari's edge swipe,
 * Android's predictive back), where a second slide would play the same move twice. Call it in the `navigate` listener,
 * before `intercept()`'s handler runs: by then the navigation has committed, and the current entry is the destination.
 *
 *   navigation.addEventListener("navigate", (event) => {
 *     const direction = pageTransitionDirection(event);
 *     event.intercept({ handler: () => startPageTransition(direction, () => show(event.destination.url)) });
 *   });
 */
export function pageTransitionDirection(
  event: NavigationLike,
  currentIndex: number = navigationSourceIndex(event.destination.index),
): PageTransitionDirection | null {
  if (event.hasUAVisualTransition) return null;
  if (event.navigationType === "push") return "forward";
  if (event.navigationType !== "traverse") return null;
  const to = event.destination.index;
  if (to < 0 || currentIndex < 0 || to === currentIndex) return null;
  return to < currentIndex ? "back" : "forward";
}

// The index the navigation leaves: the current entry's in the `navigate` listener, the transition's `from` once it has
// committed (in `intercept()`'s handler), where the current entry is already the destination.
function navigationSourceIndex(destinationIndex: number): number {
  const navigation = globalThis.navigation;
  const current = navigation?.currentEntry?.index ?? -1;
  if (current >= 0 && current === destinationIndex) return navigation?.transition?.from?.index ?? -1;
  return current;
}
