// Light or dark: the `.dark` class and `color-scheme` on <html>, the visitor's choice in localStorage, and the
// script that applies it before first paint. Outside a client module, so a server layout can render the script.

export type ColorScheme = "light" | "dark";

// What a visitor who hasn't chosen sees: a site that opens light whatever the system says ("light"), or an app that
// follows the system until the user picks ("system").
export type ColorSchemeDefault = ColorScheme | "system";

export const COLOR_SCHEME_STORAGE_KEY = "angle-color-scheme";
const key = COLOR_SCHEME_STORAGE_KEY;
const darkQuery = "(prefers-color-scheme: dark)";

// Run it inline in the document's <head>, before first paint, or the page flashes the default before the stored
// choice: <script dangerouslySetInnerHTML={{ __html: colorSchemeScript("light") }} />, or Astro's
// <script is:inline set:html={colorSchemeScript("light")} />. Under 400 bytes for any default (a test checks).
export function colorSchemeScript(defaultScheme: ColorSchemeDefault = "light"): string {
  const fallback =
    defaultScheme === "system"
      ? `matchMedia(${JSON.stringify(darkQuery)}).matches?"dark":"light"`
      : JSON.stringify(defaultScheme === "dark" ? "dark" : "light");
  return `!function(){try{var s=localStorage.getItem(${JSON.stringify(key)})}catch(e){}if(s!="light"&&s!="dark")s=${fallback};var r=document.documentElement;r.classList.toggle("dark",s=="dark");r.style.colorScheme=s}()`;
}

// Storage can throw (disabled cookies, private mode) or hold anything: neither is a choice.
export function storedColorScheme(): ColorScheme | null {
  try {
    const stored = localStorage.getItem(key);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    return null;
  }
}

// A choice made on this page, which outlasts the OS's next change even where storage is blocked.
let pageChoice: ColorScheme | null = null;

export function chosenColorScheme(): ColorScheme | null {
  return storedColorScheme() ?? pageChoice;
}

export function saveColorScheme(scheme: ColorScheme): void {
  pageChoice = scheme;
  try {
    localStorage.setItem(key, scheme);
  } catch {}
}

export function forgetColorScheme(): void {
  pageChoice = null;
  try {
    localStorage.removeItem(key);
  } catch {}
}

export function systemColorScheme(): ColorScheme {
  return typeof matchMedia === "function" && matchMedia(darkQuery).matches ? "dark" : "light";
}

export function darkSchemeQuery(): MediaQueryList | null {
  return typeof matchMedia === "function" ? matchMedia(darkQuery) : null;
}

export function resolveColorScheme(defaultScheme: ColorSchemeDefault): ColorScheme {
  return storedColorScheme() ?? (defaultScheme === "system" ? systemColorScheme() : defaultScheme);
}

export function currentColorScheme(): ColorScheme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyColorScheme(scheme: ColorScheme): void {
  const root = document.documentElement;
  root.classList.toggle("dark", scheme === "dark");
  root.style.colorScheme = scheme;
  syncThemeColor();
}

// The browser's own chrome (Android's address bar, an installed app's title bar, desktop Safari's tab bar) takes the
// page's ground from <meta name="theme-color">, read here from the theme once the class has changed. iOS 26 Safari
// ignores it and tints from the top fixed or sticky element, so a sticky header's ground is `bg-background` too.
export function syncThemeColor(): void {
  const colour = getComputedStyle(document.documentElement).getPropertyValue("--background").trim();
  if (!colour) return;
  let metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
  if (metas.length === 0) {
    const meta = Object.assign(document.createElement("meta"), { name: "theme-color" });
    document.head.append(meta);
    metas = [meta];
  }
  for (const meta of metas) meta.content = colour;
}
