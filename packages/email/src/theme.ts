// An email theme: the colours, fonts and logo an email is drawn with, and who sends it. angleTheme is Angle's, from
// @angleos/brand; createTheme makes one for a client's brand. Every text colour is checked against the surface it
// sits on, and one under WCAG AA (4.5:1) is replaced, so no theme can send an email people can't read.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { contrast, radius, themes, type } from "@angleos/brand";
import { type EmailColor, type EmailColors, emailColors, type EmailTokens } from "@angleos/ui/email";

export interface EmailLogo {
  /** https, PNG or JPEG, at twice the size it shows at. */
  src: string;
  /** In its place in dark mode. */
  darkSrc?: string;
  /** The size it shows at, in px. */
  width: number;
  height: number;
  /** Read out in its place, and shown while images are off: the sender's name. */
  alt: string;
}

export interface EmailTheme {
  /** The sender's name, as subjects and the footer say it: "Angle". */
  name: string;
  tokens: EmailTokens;
  logo: EmailLogo;
  /** Where the logo links to. */
  url?: string;
  /** The sender's postal address, for the footer: commercial email must carry one (CAN-SPAM). */
  address?: string;
  /** What createTheme replaced, and why. */
  warnings: string[];
}

export interface ThemeInput {
  name: string;
  /** Any colour left out takes the safe default's. */
  light: Partial<EmailColors>;
  dark?: Partial<EmailColors>;
  fontSans?: string;
  fontMono?: string;
  fontFaceCss?: string;
  /** px or rem. Default 0.625rem. */
  radius?: string;
  logo: EmailLogo;
  url?: string;
  address?: string;
}

/** Text colours and the surface each is read on. */
const textPairs: [text: EmailColor, surface: EmailColor][] = [
  ["foreground", "background"],
  ["muted-foreground", "background"],
  ["muted-foreground", "muted"],
  ["card-foreground", "card"],
  ["primary-foreground", "primary"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["destructive", "background"],
  ["caution", "background"],
  ["success", "background"],
];

/** WCAG AA for body text. */
export const minContrast = 4.5;

/** Neutral greys, black on white and white on near-black: what a colour a theme leaves out, or fails, falls back to. */
export const safeLight: EmailColors = {
  background: "#FFFFFF", foreground: "#111111",
  card: "#FFFFFF", "card-foreground": "#111111",
  primary: "#111111", "primary-foreground": "#FFFFFF",
  secondary: "#F2F2F2", "secondary-foreground": "#111111",
  muted: "#F2F2F2", "muted-foreground": "#555555",
  accent: "#F2F2F2", "accent-foreground": "#111111",
  destructive: "#B3000C", caution: "#8A4B00", success: "#0B5A26",
  border: "#E0E0E0", input: "#E0E0E0",
};

export const safeDark: EmailColors = {
  background: "#111111", foreground: "#F2F2F2",
  card: "#1A1A1A", "card-foreground": "#F2F2F2",
  primary: "#F2F2F2", "primary-foreground": "#111111",
  secondary: "#262626", "secondary-foreground": "#F2F2F2",
  muted: "#262626", "muted-foreground": "#B3B3B3",
  accent: "#262626", "accent-foreground": "#F2F2F2",
  destructive: "#FF7A7A", caution: "#F5B35C", success: "#7FD99A",
  border: "#333333", input: "#333333",
};

const sansStack = (family: string) => `"${family}", "${family} Fallback", Arial, Helvetica, sans-serif`;
const monoStack = (family: string) => `"${family}", "${family} Fallback", "Courier New", Courier, monospace`;

export function createTheme(input: ThemeInput): EmailTheme {
  const warnings: string[] = [];
  const light = checked("light", { ...safeLight, ...input.light }, warnings);
  const dark = checked("dark", { ...safeDark, ...input.dark }, warnings);
  return {
    name: input.name,
    tokens: {
      light,
      dark,
      fontSans: input.fontSans ?? "Arial, Helvetica, sans-serif",
      fontMono: input.fontMono ?? '"Courier New", Courier, monospace',
      fontFaceCss: input.fontFaceCss,
      radius: input.radius ?? "0.625rem",
    },
    logo: input.logo,
    url: input.url,
    address: input.address,
    warnings,
  };
}

/** Each text colour under 4.5:1 on its surface becomes black or white, whichever reads better on it. */
function checked(scheme: string, colors: EmailColors, warnings: string[]): EmailColors {
  const out = { ...colors };
  for (const name of emailColors) {
    if (!/^#[0-9a-f]{6}$/i.test(out[name])) {
      warnings.push(`${scheme} ${name}: ${JSON.stringify(out[name])} isn't #RRGGBB; using the safe default`);
      out[name] = (scheme === "dark" ? safeDark : safeLight)[name];
    }
  }
  for (const [text, surface] of textPairs) {
    const ratio = contrast(out[text], out[surface]);
    if (ratio >= minContrast) continue;
    const black = contrast("#000000", out[surface]);
    const white = contrast("#FFFFFF", out[surface]);
    const fallback = black >= white ? "#000000" : "#FFFFFF";
    warnings.push(
      `${scheme} ${text} ${out[text]} on ${surface} ${out[surface]} is ${ratio.toFixed(2)}:1, under ${minContrast}:1; using ${fallback}`,
    );
    out[text] = fallback;
  }
  return out;
}

/** @angleos/brand's Geist and Geist Mono on cdn.anglehq.net, for the clients that load web fonts. */
function brandFontFaces(): string {
  const path = createRequire(import.meta.url).resolve("@angleos/brand/cdn-fonts.css");
  return readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").trim();
}

const pick = (colors: Record<string, string>) =>
  Object.fromEntries(emailColors.map((name) => [name, colors[name]])) as EmailColors;

/** Angle's: Paper (white) for light mode and Night for dark, as the apps use them; Geist; the email logos. */
export const angleTheme: EmailTheme = createTheme({
  name: "Angle",
  light: pick(themes.paper.colors),
  dark: pick(themes.night.colors),
  fontSans: sansStack(type.sans.family),
  fontMono: monoStack(type.mono.family),
  fontFaceCss: brandFontFaces(),
  radius,
  logo: {
    src: "https://cdn.anglehq.net/brand/email/angle-email-logo-light.png",
    darkSrc: "https://cdn.anglehq.net/brand/email/angle-email-logo-night.png",
    // The brand's size for an email header: 800 × 112 shown at 400 px (2×).
    width: 400,
    height: 56,
    alt: "Angle",
  },
  url: "https://anglehq.net",
});
