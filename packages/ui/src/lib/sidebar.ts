// The sidebar's state that outlives the page, outside a client module so a server layout can read it too.

// Whether the desktop sidebar is open, kept in a cookie so the server renders the page as it was left: reading it after
// hydration would flash the open sidebar and then slide it away.
export const SIDEBAR_COOKIE_NAME = "sidebar_state";

// "from-lg" until the user collapses or expands it: docked from lg, where the page keeps room beside it, and collapsed
// on a tablet, where docked it left the page narrower than a phone (angle-ai#4601).
export type SidebarDefault = boolean | "from-lg";

export function sidebarDefaultFromCookie(value: string | undefined): SidebarDefault {
  if (value === "true") return true;
  if (value === "false") return false;
  return "from-lg";
}

// The desktop-layout sidebar's width, kept per browser in rems, so it scales with the text size. It lives on <html>,
// set before first paint by sidebarWidthScript: a static export has no server to read a cookie, and its first paint
// may come before the sidebar's provider, so this is localStorage rather than a cookie.
export const SIDEBAR_WIDTH_REM = { min: 12, default: 16, max: 28 };

export const SIDEBAR_WIDTH_STORAGE_KEY = "sidebarWidth";
const key = SIDEBAR_WIDTH_STORAGE_KEY;
const maxWindowShare = 0.4;
const cssVariable = "--sidebar-width";

// CSS holds the window's limit, so a narrower window or an iPad narrows the sidebar with no script and no jump, and
// widening the window brings the stored width back. styles.css has the default's.
export function sidebarWidthCss(rem: number | string): string {
  const { min, max } = SIDEBAR_WIDTH_REM;
  return `clamp(${min}rem, ${rem}rem, min(${max}rem, ${maxWindowShare * 100}vw))`;
}

const [cssBefore, cssAfter] = sidebarWidthCss("|").split("|");
const storedNumber = /^\d+(\.\d+)?$/;

// Run it inline in the document's <head>, before first paint: <script dangerouslySetInnerHTML={{ __html: … }} />.
export const sidebarWidthScript = `try{var w=localStorage.getItem(${JSON.stringify(key)});if(${storedNumber}.test(w))document.documentElement.style.setProperty(${JSON.stringify(cssVariable)},${JSON.stringify(cssBefore)}+w+${JSON.stringify(cssAfter)})}catch(e){}`;

// Storage can throw (disabled cookies, private mode): the width then stays the default.
export function storedSidebarWidth(): number {
  try {
    const stored = localStorage.getItem(key);
    if (stored && storedNumber.test(stored)) {
      return clampSidebarWidth(Number(stored), SIDEBAR_WIDTH_REM.max);
    }
  } catch {}
  return SIDEBAR_WIDTH_REM.default;
}

export function clampSidebarWidth(rem: number, maxRem: number): number {
  const clamped = Math.max(SIDEBAR_WIDTH_REM.min, Math.min(rem, maxRem));
  return Math.round(clamped * 100) / 100;
}

// The widest the window allows, in the same rems: the smaller of the fixed limit and the window's share.
export function maxSidebarWidth(windowPx: number, rootFontPx: number): number {
  const widest = Math.min(SIDEBAR_WIDTH_REM.max, (windowPx * maxWindowShare) / rootFontPx);
  return Math.round(Math.max(SIDEBAR_WIDTH_REM.min, widest) * 100) / 100;
}

export function showSidebarWidth(rem: number): void {
  document.documentElement.style.setProperty(cssVariable, sidebarWidthCss(rem));
}

export function saveSidebarWidth(rem: number): void {
  try {
    localStorage.setItem(key, String(rem));
  } catch {}
}
