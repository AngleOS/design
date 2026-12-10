// The <head> CSS: web fonts, and dark mode for the clients that offer it. Everything else is inline, so a client
// that strips <style> (Gmail on a non-Google account, some Android apps) shows the light theme as it is.
//
// - Apple Mail, iOS Mail and Outlook for Mac follow prefers-color-scheme.
// - Outlook.com and Outlook's apps recolour an email themselves and mark it with data-ogsc (text) and data-ogsb
//   (backgrounds): rules under those attributes put the theme's own dark colours back. They go in a <style> of their
//   own, as a client that can't parse an attribute selector may drop the block it's in.
// - Gmail and classic Outlook apply neither; Gmail's apps invert the light theme themselves.
import type { EmailStyles, Style } from "./styles.js";

/** The class of the image shown in light mode, and of the one shown in its place in dark mode (Logo). */
export const lightOnly = "e-light";
export const darkOnly = "e-dark";

const showDark = `.${lightOnly} { display: none !important; } .${darkOnly} { display: block !important; max-height: none !important; overflow: visible !important; }`;

/** The first <style>: the web fonts, and prefers-color-scheme's dark rules. */
export function headCss(styles: EmailStyles): string {
  const rules = [...styles.darkRules()].map(([marker, style]) => rule(`.${marker}`, style)).join(" ");
  // Classic Outlook reads @font-face and then shows Times New Roman when the font is missing: it skips @media, so the
  // fonts inside one never reach it and it takes the first installed font in the stack.
  const fonts = styles.tokens.fontFaceCss ? `@media screen { ${styles.tokens.fontFaceCss.trim()} } ` : "";
  return `${fonts}@media (prefers-color-scheme: dark) { ${rules} ${showDark} }`;
}

/** The second <style>: Outlook.com's dark mode. */
export function outlookDarkCss(styles: EmailStyles): string {
  const rules: string[] = [];
  for (const [marker, style] of styles.darkRules()) {
    const text: Style = {};
    const fill: Style = {};
    for (const [k, v] of Object.entries(style)) (k === "color" || k === "textDecorationColor" ? text : fill)[k] = v;
    if (Object.keys(text).length) rules.push(rule(`[data-ogsc] .${marker}`, text));
    if (Object.keys(fill).length) rules.push(rule(`[data-ogsb] .${marker}`, fill));
  }
  rules.push(`[data-ogsc] ${showDark.replaceAll("} .", "} [data-ogsc] .")}`);
  return rules.join(" ");
}

function rule(selector: string, style: Style): string {
  return `${selector} { ${Object.entries(style).map(([k, v]) => `${cssProperty(k)}: ${v} !important;`).join(" ")} }`;
}

/** `backgroundColor` → `background-color`. */
export function cssProperty(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** A style object as an inline style attribute's value. */
export function cssText(style: Record<string, string | number | undefined>): string {
  return Object.entries(style)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${cssProperty(k)}:${typeof v === "number" && v !== 0 ? `${v}px` : v}`)
    .join(";");
}
