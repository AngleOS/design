// The history entries this package pushes over the page's own, all with the page's URL and a copy of the router's
// state, which the router then reads on them as on the page's own: an open overlay's (useBackCloses) and the
// unsaved-changes guard's (useUnsavedChanges). Each marks its own; an entry pushed over one copies its state, marks
// and all, so each knows which entries it pushed by more than its mark.

// The guard's entry.
export const guardKey = "__unsavedChanges";
// The ids of the overlays open at an overlay's entry, oldest first, and how many overlay entries lie in a row there,
// this one the last, over the page's own entry or the guard's.
export const overlaysKey = "__overlays";
export const overlayDepthKey = "__overlayDepth";

// A step back off the guard's entry that useUnsavedChanges has under way, which the router never sees.
export const guardStep = { underWay: false };

export function stateObject(state: unknown): Record<string, unknown> {
  return typeof state === "object" && state !== null ? (state as Record<string, unknown>) : {};
}

export function isGuard(state: unknown): boolean {
  return guardKey in stateObject(state);
}

// An overlay's entry; the guard's pushed over one carries its marks too.
export function isOverlayEntry(state: unknown): boolean {
  return !isGuard(state) && overlayDepth(state) > 0;
}

export function overlayIds(state: unknown): string[] {
  const ids = stateObject(state)[overlaysKey];
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

export function overlayDepth(state: unknown): number {
  const depth = stateObject(state)[overlayDepthKey];
  return typeof depth === "number" ? depth : 0;
}

// Our marks on an entry, and the entry's state without them.
function marks(state: unknown): Record<string, unknown> {
  const all = stateObject(state);
  return Object.fromEntries(
    [guardKey, overlaysKey, overlayDepthKey].filter((key) => key in all).map((key) => [key, all[key]]),
  );
}

export function withoutMarks(state: unknown): Record<string, unknown> {
  const { [guardKey]: _guard, [overlaysKey]: _ids, [overlayDepthKey]: _depth, ...rest } = stateObject(state);
  return rest;
}

let keeping = false;

/**
 * A router replaces the state of the entry it is on, ours included: Next's does it with a state of its own on every
 * router.refresh(), router.replace() and server action that revalidates. Our marks go on to the new state, so an entry
 * of ours is still known as ours once it has been replaced, and closing its overlay still steps off it. A state that
 * carries marks of its own, as one of ours does, is left as it is.
 */
export function keepMarks() {
  if (keeping) return;
  keeping = true;
  const replaceState = window.history.replaceState;
  window.history.replaceState = function (this: History, data: unknown, unused: string, url?: string | URL | null) {
    const kept = marks(this.state);
    const keep = Object.keys(kept).length > 0 && Object.keys(marks(data)).length === 0;
    return replaceState.call(this, keep ? { ...stateObject(data), ...kept } : data, unused, url);
  };
}

/**
 * Puts the state and URL of the entry we stepped off, as a router last left them there, on the entry we landed on,
 * which keeps its own marks: the router never saw the step, so it still shows what it showed there, such as a query
 * that a filter in a closed sheet set with router.replace().
 */
export function carryOver(from: unknown, href: string) {
  const state = { ...withoutMarks(from), ...marks(window.history.state) };
  window.history.replaceState(state, "", href);
}

// A plain click on a link to another page of this site, which the app's router (or the browser) is about to follow.
export function leavingLink(event: MouseEvent): HTMLAnchorElement | undefined {
  if (event.defaultPrevented || event.button !== 0) return undefined;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return undefined;
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return undefined;
  if (link.target && link.target !== "_self") return undefined;
  const to = new URL(link.href, window.location.href);
  const here = window.location;
  const leaves =
    to.origin === here.origin && (to.pathname !== here.pathname || to.search !== here.search);
  return leaves ? link : undefined;
}
