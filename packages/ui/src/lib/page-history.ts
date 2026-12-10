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
