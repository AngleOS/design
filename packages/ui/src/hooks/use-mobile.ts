"use client";

import * as React from "react";

const MOBILE_BREAKPOINT = 768;

export function useIsMobile() {
  return !!useIsMobileOnceMounted();
}

// undefined until it mounts, as on the server: what renders before then lays itself out for both with md: and max-md:.
export function useIsMobileOnceMounted(): boolean | undefined {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined);

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    };
    mql.addEventListener("change", onChange);
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return isMobile;
}

// useIsMobile is false until it mounts; this knows the viewport on the first render, for what must not flash open
// on a phone. The server can't know and assumes a phone.
export function useIsMobileFromFirstRender() {
  return React.useSyncExternalStore(subscribeToViewport, isMobileViewport, () => true);
}

function subscribeToViewport(onChange: () => void) {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function isMobileViewport() {
  return window.innerWidth < MOBILE_BREAKPOINT;
}

// Tailwind's lg, from the first render. The server can't know and assumes a wide screen, so what it lays out beside
// the page must hide below lg until this knows.
export function useIsWide() {
  return React.useSyncExternalStore(subscribeToWide, isWideViewport, () => true);
}

const WIDE = "(min-width: 1024px)";

function subscribeToWide(onChange: () => void) {
  const mql = window.matchMedia(WIDE);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function isWideViewport() {
  return window.matchMedia(WIDE).matches;
}

// A phone on its side, wider than the phone layout, from the first render. The server can't know and assumes it isn't.
export function useIsShort() {
  return React.useSyncExternalStore(subscribeToShort, isShortViewport, () => false);
}

const SHORT_BREAKPOINT = 500;

function subscribeToShort(onChange: () => void) {
  const mql = window.matchMedia(`(max-height: ${SHORT_BREAKPOINT - 1}px)`);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function isShortViewport() {
  return window.innerHeight < SHORT_BREAKPOINT;
}

// A phone either way up, for what opens as a sheet rather than a popover or a centred dialog: narrower than the phone
// layout, or a touch screen as small as a phone's (844×390 on its side), where a popover's search box sits under a
// keyboard that covers most of the screen. The layout itself follows the width alone, as md: does, so the sidebar and
// the top bar keep useIsMobile. The server can't know and assumes it isn't.
//
// It reads the screen, not the window's height, so a keyboard never changes the answer: Android Chrome shrinks the
// window when the keyboard opens (interactive-widget=resizes-content), and a tablet's 800 px would read as a phone's
// mid-sentence, swapping a ResponsiveDialog for a sheet under the fingers.
export function useIsPhone() {
  return React.useSyncExternalStore(subscribeToPhone, isPhoneViewport, () => false);
}

const COARSE = "(pointer: coarse)";

function subscribeToPhone(onChange: () => void) {
  const queries = [`(max-width: ${MOBILE_BREAKPOINT - 1}px)`, COARSE].map((query) => window.matchMedia(query));
  for (const query of queries) query.addEventListener("change", onChange);
  return () => {
    for (const query of queries) query.removeEventListener("change", onChange);
  };
}

function isPhoneViewport() {
  return isMobileViewport() || (window.matchMedia(COARSE).matches && isPhoneScreen());
}

function isPhoneScreen() {
  return Math.min(window.screen.width, window.screen.height) < SHORT_BREAKPOINT;
}
