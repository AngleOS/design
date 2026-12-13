// Storybook-only print brand presets and browser font loader for Print & Merch stories.
// Angle and Angle Games come directly from @angleos/print (derived from @angleos/brand);
// Saltmarsh is a Storybook-only fictional client fixture (never shipped in any @angleos/* tarball).
import opentype, { type Font } from "opentype.js";
import {
  angleGamesPrintBrand,
  anglePrintBrand,
  printFontUrls,
  type PersonInput,
  type PrintBrand,
  type PrintFonts,
} from "@angleos/print";
import type { StoryThemeName } from "../brand-slots.js";

export type PrintStoryBrandId = "angle" | "angle-games" | "saltmarsh";

const SALTMARSH_LOGOS = {
  light: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 40" role="img" aria-label="Saltmarsh"><title>Saltmarsh</title><circle cx="18" cy="20" r="14" fill="none" stroke="#9C4A1A" stroke-width="3"/><path d="M8 23c4-4 7-4 10 0s6 4 10 0" fill="none" stroke="#9C4A1A" stroke-width="3"/><text x="44" y="27" fill="#30231B" font-family="Georgia, serif" font-size="24" font-weight="700">Saltmarsh</text></svg>`,
  dark: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 40" role="img" aria-label="Saltmarsh"><title>Saltmarsh</title><circle cx="18" cy="20" r="14" fill="none" stroke="#D98D54" stroke-width="3"/><path d="M8 23c4-4 7-4 10 0s6 4 10 0" fill="none" stroke="#D98D54" stroke-width="3"/><text x="44" y="27" fill="#F5ECE0" font-family="Georgia, serif" font-size="24" font-weight="700">Saltmarsh</text></svg>`,
  icon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" role="img" aria-label="Saltmarsh"><title>Saltmarsh</title><circle cx="20" cy="20" r="14" fill="none" stroke="#9C4A1A" stroke-width="3"/><path d="M10 23c4-4 7-4 10 0s6 4 10 0" fill="none" stroke="#9C4A1A" stroke-width="3"/></svg>`,
  iconDark: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" role="img" aria-label="Saltmarsh"><title>Saltmarsh</title><circle cx="20" cy="20" r="14" fill="none" stroke="#D98D54" stroke-width="3"/><path d="M10 23c4-4 7-4 10 0s6 4 10 0" fill="none" stroke="#D98D54" stroke-width="3"/></svg>`,
  "mono-dark": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 40" role="img" aria-label="Saltmarsh"><title>Saltmarsh</title><circle cx="18" cy="20" r="14" fill="none" stroke="#30231B" stroke-width="3"/><path d="M8 23c4-4 7-4 10 0s6 4 10 0" fill="none" stroke="#30231B" stroke-width="3"/><text x="44" y="27" fill="#30231B" font-family="Georgia, serif" font-size="24" font-weight="700">Saltmarsh</text></svg>`,
  "mono-light": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 40" role="img" aria-label="Saltmarsh"><title>Saltmarsh</title><circle cx="18" cy="20" r="14" fill="none" stroke="#F5ECE0" stroke-width="3"/><path d="M8 23c4-4 7-4 10 0s6 4 10 0" fill="none" stroke="#F5ECE0" stroke-width="3"/><text x="44" y="27" fill="#F5ECE0" font-family="Georgia, serif" font-size="24" font-weight="700">Saltmarsh</text></svg>`,
} as const;

/** Storybook-only Saltmarsh demo brand matching packages/brand/tests/fixtures/saltmarsh/brand.json. */
export function saltmarshStoryPrintBrand(): PrintBrand {
  const colourways: PrintBrand["colourways"] = {
    light: {
      ground: "cream",
      mark: "terracotta",
      word: "espresso",
      groundHex: "#FAF5EE",
      markHex: "#9C4A1A",
      wordHex: "#30231B",
      note: "default light surface",
    },
    dark: {
      ground: "roast",
      mark: "amber",
      word: "linen",
      groundHex: "#241D18",
      markHex: "#D98D54",
      wordHex: "#F5ECE0",
      note: "default dark surface",
    },
    "mono-dark": {
      ground: null,
      mark: "espresso",
      word: "espresso",
      groundHex: null,
      markHex: "#30231B",
      wordHex: "#30231B",
      note: "on light photography",
    },
    "mono-light": {
      ground: null,
      mark: "linen",
      word: "linen",
      groundHex: null,
      markHex: "#F5ECE0",
      wordHex: "#F5ECE0",
      note: "on dark photography",
    },
  };
  return {
    slug: "saltmarsh",
    name: "Saltmarsh",
    url: "https://saltmarsh.example",
    palette: {
      cream: { name: "Cream", hex: "#FAF5EE", role: "Light surface ground" },
      espresso: { name: "Espresso", hex: "#30231B", role: "Primary text on light surfaces" },
      terracotta: { name: "Terracotta", hex: "#9C4A1A", role: "Primary accent and mark on light grounds" },
      roast: { name: "Roast", hex: "#241D18", role: "Dark surface ground" },
      amber: { name: "Amber", hex: "#D98D54", role: "Primary accent and mark on dark grounds" },
      linen: { name: "Linen", hex: "#F5ECE0", role: "Primary text on dark surfaces" },
    },
    colourways,
    logos: {
      horizontal: { svg: SALTMARSH_LOGOS.light },
      dark: { svg: SALTMARSH_LOGOS.dark },
      icon: { svg: SALTMARSH_LOGOS.icon },
      "mono-dark": { svg: SALTMARSH_LOGOS["mono-dark"] },
      "mono-light": { svg: SALTMARSH_LOGOS["mono-light"] },
    },
    logoSvg({ lockup = "horizontal", colourway = "light" } = {}) {
      if (!Object.hasOwn(colourways, colourway)) {
        throw new Error(`Saltmarsh: unapproved colourway ${JSON.stringify(colourway)}`);
      }
      if (lockup === "icon") return colourway === "dark" ? SALTMARSH_LOGOS.iconDark : SALTMARSH_LOGOS.icon;
      if (colourway === "dark") return SALTMARSH_LOGOS.dark;
      if (colourway === "mono-dark") return SALTMARSH_LOGOS["mono-dark"];
      if (colourway === "mono-light") return SALTMARSH_LOGOS["mono-light"];
      return SALTMARSH_LOGOS.light;
    },
    fonts: [
      { role: "sans", family: "Iowan Old Style", files: [] },
      { role: "display", family: "Georgia", files: [] },
      { role: "mono", family: "Menlo", files: [] },
    ],
    rules: {
      clearSpace: "1 wave height",
      minWidth: { horizontal: 96, icon: 20 },
      do: ["Use the horizontal lockup in headers and print stationery."],
      dont: ["Set the terracotta mark on roast dark surfaces."],
    },
  };
}

export const STORY_PRINT_BRANDS: Record<PrintStoryBrandId, PrintBrand> = {
  angle: anglePrintBrand(),
  "angle-games": angleGamesPrintBrand(),
  saltmarsh: saltmarshStoryPrintBrand(),
};

export const DEFAULT_PEOPLE: Record<PrintStoryBrandId, Required<Pick<PersonInput, "name" | "title" | "email" | "phone" | "site">>> = {
  angle: {
    name: "Colton Moore",
    title: "Founder & Principal Engineer",
    email: "colton@anglehq.net",
    phone: "+1 (512) 555-0194",
    site: "anglehq.net",
  },
  "angle-games": {
    name: "Colton Moore",
    title: "Creative Director",
    email: "colton@anglehq.net",
    phone: "+1 (512) 555-0194",
    site: "anglehq.net",
  },
  saltmarsh: {
    name: "Clara Bennett",
    title: "Head Roaster",
    email: "clara@saltmarsh.example",
    phone: "+1 (207) 555-0142",
    site: "saltmarsh.example",
  },
};

/** Maps Storybook's toolbar theme global to a print brand (Neutral previews Angle by default). */
export function storyThemeToPrintBrand(theme: StoryThemeName): PrintStoryBrandId {
  if (theme === "demo") return "saltmarsh";
  if (theme === "angle-games") return "angle-games";
  return "angle";
}

interface LoadedStoryFonts {
  display: Font;
  sansRegular: Font;
  sansSemiBold: Font;
  monoRegular: Font;
  altDisplay: Font;
}

let cachedFonts: Promise<LoadedStoryFonts> | undefined;

async function fetchFont(url: URL): Promise<Font> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load font ${url.href}: HTTP ${res.status}`);
  return opentype.parse(await res.arrayBuffer());
}

/** Loads the exact same TTF font binaries the CLI uses so Storybook downloads byte-for-byte identical PDFs. */
export function loadStoryPrintFonts(): Promise<LoadedStoryFonts> {
  cachedFonts ??= Promise.all([
    fetchFont(printFontUrls.display),
    fetchFont(printFontUrls.sansRegular),
    fetchFont(printFontUrls.sansSemiBold),
    fetchFont(printFontUrls.monoRegular),
    fetchFont(printFontUrls.angleGamesDisplay),
  ]).then(([display, sansRegular, sansSemiBold, monoRegular, altDisplay]) => ({
    display,
    sansRegular,
    sansSemiBold,
    monoRegular,
    altDisplay,
  }));
  return cachedFonts;
}

export function fontsForStoryBrand(all: LoadedStoryFonts, brandId: PrintStoryBrandId): PrintFonts {
  if (brandId === "angle") {
    return { display: all.display, sans: all.sansRegular, mono: all.monoRegular };
  }
  if (brandId === "angle-games") {
    return { display: all.altDisplay, sans: all.sansRegular, mono: all.monoRegular };
  }
  return { display: all.sansSemiBold, sans: all.sansRegular, mono: all.monoRegular };
}
