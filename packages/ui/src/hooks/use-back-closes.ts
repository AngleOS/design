"use client";

import { useEffect, useRef } from "react";

// The history entry of each kind of overlay (key) is shared by every one of that kind on the page: one opening as
// another closes takes over the entry the closed one leaves, and must not be closed by the back() that removes it.
type Entry = { pendingBack?: number; backInFlight: boolean };
const entries = new Map<string, Entry>();

// useBackCloses gives an open overlay that covers the page, as the image viewer does, a history entry of its own, so
// the phone's back gesture closes it rather than leaving the page; closing it any other way takes that entry back off.
// The entry's removal waits a task, so that React's development-mode effect rerun, or the next overlay opened at once,
// finds the entry still there instead of stacking a second one. One that opens while that back() is already under way
// waits for its popstate and then pushes an entry of its own. An overlay opened over another, each with its own key,
// stacks its entry on the other's: going back from it leaves the one beneath open.
export function useBackCloses(key: string, open: boolean, close: () => void) {
  const latestClose = useRef(close);
  latestClose.current = close;
  useEffect(() => {
    if (!open) return;
    const entry = entryFor(key);
    window.clearTimeout(entry.pendingBack);
    const enter = () => {
      if (!window.history.state?.[key]) {
        window.history.pushState({ ...window.history.state, [key]: true }, "");
      }
    };
    let awaitingBack = entry.backInFlight;
    if (!awaitingBack) enter();
    const popstate = () => {
      if (awaitingBack) {
        awaitingBack = false;
        enter();
      } else if (!window.history.state?.[key]) {
        latestClose.current();
      }
    };
    window.addEventListener("popstate", popstate);
    return () => {
      window.removeEventListener("popstate", popstate);
      entry.pendingBack = window.setTimeout(() => takeEntryBack(key, entry));
    };
  }, [key, open]);
}

function entryFor(key: string): Entry {
  let entry = entries.get(key);
  if (!entry) {
    entry = { backInFlight: false };
    entries.set(key, entry);
  }
  return entry;
}

function takeEntryBack(key: string, entry: Entry) {
  if (entry.backInFlight || !window.history.state?.[key]) return;
  entry.backInFlight = true;
  window.addEventListener("popstate", () => (entry.backInFlight = false), { once: true });
  window.history.back();
}
