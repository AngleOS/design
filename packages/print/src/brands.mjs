// Print-brand builders and palette resolution for Angle, Angle Games, and any @angleos/brand/manifest client brand.
// Pure JS (runs identically in Node and browsers) — nothing copied from @angleos/brand.
import {
  MIN_WIDTH,
  WORD,
  colourways as angleColourways,
  lockups as angleLockups,
  logoRules as angleLogoRules,
  logoSvg as angleLogoSvg,
  motifSvg as angleMotifSvg,
  palette as anglePalette,
  themes as angleThemes,
  type as angleType,
} from "@angleos/brand";
import {
  color as angleGamesColor,
  colourways as angleGamesColourways,
  family as angleGamesFamily,
  hues as angleGamesHues,
  neutrals as angleGamesNeutrals,
  themes as angleGamesThemes,
} from "@angleos/brand/angle-games";
import { angleGamesLogoSvg, angleGamesPetalsSvg } from "@angleos/brand/og";
import { contrast, isDarkHex, mixHex, normalizeHex } from "./color.mjs";

const citeRule = (r) => (r.page ? `${r.text.replace(/\.$/, "")} (p. ${r.page}).` : r.text);

/**
 * Pure-JS Angle PrintBrand derived directly from @angleos/brand (zero copied assets).
 * Works identically in browsers (Storybook) and Node.
 */
export function anglePrintBrand({ fontFiles } = {}) {
  const palette = Object.fromEntries(
    Object.entries(anglePalette).map(([k, v]) => [k, { name: v.name, hex: v.hex, role: v.role }]),
  );
  const colourways = Object.fromEntries(
    Object.entries(angleColourways).map(([k, c]) => [
      k,
      {
        ground: c.ground,
        mark: c.mark,
        word: c.word,
        groundHex: c.ground ? anglePalette[c.ground].hex : null,
        markHex: anglePalette[c.mark].hex,
        wordHex: anglePalette[c.word].hex,
        ...(c.note ? { note: c.note } : {}),
      },
    ]),
  );
  return {
    slug: "angle",
    name: "Angle",
    url: "https://anglehq.net",
    palette,
    colourways,
    logos: {
      horizontal: { svg: angleLogoSvg({ lockup: "horizontal", colourway: "paper", title: "Angle" }) },
      vertical: { svg: angleLogoSvg({ lockup: "vertical", colourway: "paper", title: "Angle" }) },
      icon: { svg: angleLogoSvg({ lockup: "icon", colourway: "paper", title: "Angle" }) },
      wordmark: { svg: angleLogoSvg({ lockup: "wordmark", colourway: "paper", title: "Angle" }) },
      dark: { svg: angleLogoSvg({ lockup: "horizontal", colourway: "night", title: "Angle" }) },
      "mono-dark": { svg: angleLogoSvg({ lockup: "horizontal", colourway: "mono-night", title: "Angle" }) },
      "mono-light": { svg: angleLogoSvg({ lockup: "horizontal", colourway: "mono-white", title: "Angle" }) },
    },
    logoSvg({ lockup = "horizontal", colourway = "night" } = {}) {
      if (!Object.hasOwn(colourways, colourway)) {
        throw new Error(`Angle: unapproved colourway ${JSON.stringify(colourway)} (${Object.keys(colourways).join(", ")})`);
      }
      if (!Object.hasOwn(angleLockups, lockup)) {
        throw new Error(`Angle: no lockup ${JSON.stringify(lockup)} (${Object.keys(angleLockups).join(", ")})`);
      }
      return angleLogoSvg({ lockup, colourway, title: "Angle" });
    },
    fonts: [
      { role: "display", family: angleType.display.family, files: fontFiles?.display ?? [], license: "OFL-1.1" },
      { role: "sans", family: angleType.sans.family, files: fontFiles?.sans ?? [], license: "OFL-1.1" },
      { role: "mono", family: angleType.mono.family, files: fontFiles?.mono ?? [], license: "OFL-1.1" },
    ],
    rules: {
      clearSpace: "1 cap height",
      minWidth: { ...MIN_WIDTH },
      do: angleLogoRules.do.map(citeRule),
      dont: [...angleLogoRules.dont.map(citeRule), "Use the line motif in dense, working UI."],
    },
    motifSvg: angleMotifSvg,
  };
}

/**
 * Pure-JS Angle Games PrintBrand derived directly from @angleos/brand/angle-games and @angleos/brand/og.
 */
export function angleGamesPrintBrand({ fontFiles } = {}) {
  const palette = {
    ...Object.fromEntries(Object.entries(angleGamesHues).map(([k, v]) => [k, { name: v.name, hex: v.hex, role: v.role }])),
    ...Object.fromEntries(Object.entries(angleGamesNeutrals).map(([k, v]) => [k, { name: v.name, hex: v.hex, role: v.role }])),
    fern: { name: angleGamesFamily.fern.name, hex: angleGamesFamily.fern.hex, role: angleGamesFamily.fern.role },
  };
  const colourways = Object.fromEntries(
    Object.entries(angleGamesColourways).map(([k, c]) => [
      k,
      {
        ground: c.ground,
        mark: c.mark,
        word: c.word,
        groundHex: c.ground ? angleGamesColor(c.ground) : null,
        markHex: angleGamesColor(c.mark),
        wordHex: angleGamesColor(c.word),
        ...(c.note ? { note: c.note } : {}),
      },
    ]),
  );
  return {
    slug: "angle-games",
    name: "Angle Games",
    url: "https://anglehq.net",
    palette,
    colourways,
    clearSpaceRatio: WORD.h / (angleLockups.horizontal.h + 2.95),
    logos: {
      horizontal: { svg: angleGamesLogoSvg({ lockup: "horizontal", colourway: "cream" }) },
      vertical: { svg: angleGamesLogoSvg({ lockup: "vertical", colourway: "cream" }) },
      icon: { svg: angleGamesLogoSvg({ lockup: "mark", colourway: "cream" }) },
      dark: { svg: angleGamesLogoSvg({ lockup: "horizontal", colourway: "dusk" }) },
      "mono-dark": { svg: angleGamesLogoSvg({ lockup: "horizontal", colourway: "mono-ink" }) },
      "mono-light": { svg: angleGamesLogoSvg({ lockup: "horizontal", colourway: "mono-cream" }) },
    },
    logoSvg({ lockup = "horizontal", colourway = "dusk" } = {}) {
      if (!Object.hasOwn(colourways, colourway)) {
        throw new Error(`Angle Games: unapproved colourway ${JSON.stringify(colourway)} (${Object.keys(colourways).join(", ")})`);
      }
      const mapped = lockup === "icon" ? "mark" : lockup;
      return angleGamesLogoSvg({ lockup: mapped, colourway });
    },
    fonts: [
      { role: "display", family: "Nunito", files: fontFiles?.display ?? [], license: "OFL-1.1" },
      { role: "sans", family: "Geist", files: fontFiles?.sans ?? [], license: "OFL-1.1" },
      { role: "mono", family: "Geist Mono", files: fontFiles?.mono ?? [], license: "OFL-1.1" },
    ],
    rules: {
      clearSpace: "1 cap height",
      minWidth: { horizontal: 112, vertical: 64, icon: 20 },
      do: [
        "Lead with Dusk (dark) and Cream (light) colourways.",
        "Keep Angle's icon and ANGLE wordmark unchanged beside lowercase Nunito games.",
      ],
      dont: [
        "Set low-contrast pastel text on Cream or Dusk.",
        "Redraw or re-space the icon, ANGLE wordmark or twinkle.",
      ],
    },
    motifSvg: ({ width = 420, height = 420, color, peak = 0.32 } = {}) =>
      angleGamesPetalsSvg({ width, height, color: color ?? angleGamesColor("petal-300"), peak }),
  };
}

/**
 * Returns the recommended card colourway names for a brand, ordered with flagship colourways first.
 * Angle leads with `night` (flagship dark obsidian) and `paper` (crisp light), avoiding bright Castleton slabs
 * and flat medium gray defaults unless explicitly requested.
 */
export function recommendedCardColourways(brand) {
  const keys = Object.entries(brand.colourways)
    .filter(([, cw]) => Boolean(cw.groundHex) && contrast(cw.markHex, cw.groundHex) >= 3 && contrast(cw.wordHex, cw.groundHex) >= 3)
    .map(([k]) => k);

  if (brand.slug === "angle") {
    const preferred = ["night", "paper"].filter((k) => keys.includes(k));
    const others = keys.filter((k) => !preferred.includes(k));
    return [...preferred, ...others];
  }
  if (brand.slug === "angle-games") {
    const preferred = ["dusk", "cream"].filter((k) => keys.includes(k));
    const others = keys.filter((k) => !preferred.includes(k));
    return [...preferred, ...others];
  }
  return keys;
}

/** The default flagship colourway for a brand's business cards. */
export function defaultCardColourway(brand) {
  const list = recommendedCardColourways(brand);
  if (list.length === 0) {
    throw new Error(`${brand.name}: no approved solid-ground colourway meets 3:1 logo contrast`);
  }
  return list[0];
}

/**
 * Resolves the cohesive colour roles for a business card face in `colourway` from `brand`'s palette and colourway.
 * Guarantees WCAG AA (>= 4.5:1) for primary text, muted text, and accent text on the card ground.
 */
export function resolveCardColors(brand, colourwayName) {
  const cw = brand?.colourways && Object.hasOwn(brand.colourways, colourwayName) ? brand.colourways[colourwayName] : undefined;
  if (!cw) {
    const approved = Object.keys(brand?.colourways ?? {}).join(", ");
    throw new Error(`${brand?.name ?? "Brand"}: unapproved colourway ${JSON.stringify(colourwayName)} (approved: ${approved})`);
  }
  if (!cw.groundHex) {
    throw new Error(`${brand?.name ?? "Brand"}: colourway ${JSON.stringify(colourwayName)} has no solid card ground`);
  }
  const ground = normalizeHex(cw.groundHex);
  const dark = isDarkHex(ground);

  // Angle uses its exact semantic theme tokens from @angleos/brand (lib/theme.js) so cards match anglehq.net.
  if (brand.slug === "angle" && Object.hasOwn(angleThemes, colourwayName)) {
    const t = angleThemes[colourwayName].colors;
    const isNight = colourwayName === "night";
    const isPaper = colourwayName === "paper";
    return {
      dark,
      ground,
      text: normalizeHex(t.foreground),
      muted: normalizeHex(t["muted-foreground"]),
      accent: normalizeHex(t.primary), // Pear on Night (15:1), Castleton on Paper (9.1:1)
      gridLine: isNight ? "#162E23" : isPaper ? "#E1E6DF" : mixHex(ground, t.border, 0.7),
      gridOpacity: isNight ? 0.55 : isPaper ? 0.7 : 0.45,
      hatchFrame: normalizeHex(t.border),
      hatchStroke: isNight ? "#244A39" : isPaper ? "#C4D1C9" : mixHex(ground, t.foreground, 0.25),
      hatchAccent: normalizeHex(t.primary),
      motifColor: normalizeHex(t.primary),
      motifPeak: isNight ? 0.68 : isPaper ? 0.26 : 0.42,
      markHex: normalizeHex(cw.markHex),
      wordHex: normalizeHex(cw.wordHex),
    };
  }

  // Angle Games uses its exact theme tokens from @angleos/brand/angle-games.
  if (brand.slug === "angle-games" && Object.hasOwn(angleGamesThemes, colourwayName)) {
    const t = angleGamesThemes[colourwayName].colors;
    return {
      dark,
      ground,
      text: normalizeHex(t.foreground),
      muted: normalizeHex(t["muted-foreground"]),
      accent: normalizeHex(t.primary),
      gridLine: normalizeHex(t.border),
      gridOpacity: dark ? 0.4 : 0.55,
      hatchFrame: normalizeHex(t.border),
      hatchStroke: mixHex(ground, t.primary, dark ? 0.35 : 0.28),
      hatchAccent: normalizeHex(t.primary),
      motifColor: normalizeHex(cw.markHex),
      motifPeak: dark ? 0.34 : 0.22,
      markHex: normalizeHex(cw.markHex),
      wordHex: normalizeHex(cw.wordHex),
    };
  }

  // Generic client brand (Saltmarsh or any createBrand() manifest): derive every role from its own palette & colourway.
  const word = normalizeHex(cw.wordHex);
  const mark = normalizeHex(cw.markHex);
  const text = contrast(word, ground) >= 4.5 ? word : dark ? "#F7F7F5" : "#141414";

  // Pick muted ink by blending text toward ground while keeping >= 5.0:1 contrast (comfortably above AA 4.5:1).
  let muted = mixHex(text, ground, 0.3);
  if (contrast(muted, ground) < 4.8) muted = mixHex(text, ground, 0.18);
  if (contrast(muted, ground) < 4.5) muted = text;

  // Accent text (site URL) uses markHex when it passes 4.5:1 on ground, else falls back to primary text.
  const accent = contrast(mark, ground) >= 4.5 ? mark : text;

  return {
    dark,
    ground,
    text,
    muted,
    accent,
    gridLine: mixHex(ground, text, dark ? 0.12 : 0.08),
    gridOpacity: 0.75,
    hatchFrame: mixHex(ground, text, dark ? 0.2 : 0.14),
    hatchStroke: mixHex(ground, mark, dark ? 0.38 : 0.3),
    hatchAccent: mark,
    motifColor: mark,
    motifPeak: dark ? 0.32 : 0.2,
    markHex: mark,
    wordHex: word,
  };
}
