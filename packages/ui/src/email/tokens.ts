// What an email is styled with: a theme's colours as literal hex values, light and dark, its fonts and its radius.
// Mail clients evaluate no CSS variables, colour-mix() or calc(), so @angleos/ui/email resolves every class to a
// literal value from these when the email renders (styles.ts).

/** The theme colours email components use: a subset of the theming contract (src/theme.ts). */
export const emailColors = [
  "background", "foreground",
  "card", "card-foreground",
  "primary", "primary-foreground",
  "secondary", "secondary-foreground",
  "muted", "muted-foreground",
  "accent", "accent-foreground",
  "destructive",
  "caution",
  "success",
  "border", "input",
] as const;

export type EmailColor = (typeof emailColors)[number];

/** Each colour as `#RRGGBB`. */
export type EmailColors = Record<EmailColor, string>;

export interface EmailTokens {
  /** The colours a client shows by default. */
  light: EmailColors;
  /** The colours for a client in dark mode: Apple Mail, iOS Mail and Outlook.com apply them. */
  dark: EmailColors;
  /** Font stacks, first choice first. */
  fontSans: string;
  fontMono: string;
  /** `@font-face` rules for the web fonts in fontSans and fontMono, for the clients that load them. Classic Outlook
   * never sees them (dark.ts), so it takes the first installed font in the stack. */
  fontFaceCss?: string;
  /** The base corner radius, in px or rem (16 px to the rem): `rounded-lg`. */
  radius: string;
}

/**
 * Email's type scale, by Tailwind step: one step up from the web's, so body copy (`text-sm`, Text's `body`) is 16 px,
 * the smallest size Apple Mail and Gmail's apps leave unscaled, and a page's h1 (`title`, `text-2xl`) is 28 px.
 */
export const emailTypeScale = {
  xs: ["14px", "20px"],
  sm: ["16px", "24px"],
  base: ["16px", "24px"],
  lg: ["20px", "28px"],
  xl: ["22px", "30px"],
  "2xl": ["28px", "36px"],
  "3xl": ["32px", "40px"],
} as const;

/** The radius scale styles.css derives from --radius, as multiples of it. */
export const radiusScale = { sm: 0.6, md: 0.8, lg: 1, xl: 1.4, "2xl": 1.8, "3xl": 2.2, "4xl": 2.6 } as const;

export function radiusPx(radius: string): number {
  const m = /^(\d*\.?\d+)(px|rem)$/.exec(radius.trim());
  if (!m) throw new Error(`email radius ${JSON.stringify(radius)}: give it in px or rem`);
  return Number(m[1]) * (m[2] === "rem" ? 16 : 1);
}
