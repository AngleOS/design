// Storybook-only brand slots for stories of marketing and OG blocks. Because this file lives under .storybook/
// (Storybook wiring, not the library), it supplies each theme's real logo and decorative motif through the components'
// slots: Angle's from @angleos/brand, a geometric default for Neutral, Saltmarsh's fictional mark for the demo, and
// Angle Games' logo from @angleos/brand/angle-games.
import { createContext, useContext } from "react";
import { Logo, Motif } from "@angleos/brand/react";
import { ogPreset, type OgColourway } from "@angleos/brand/og";
import { color as angleGamesColor, fonts as angleGamesFonts, themes as angleGamesThemes } from "@angleos/brand/angle-games";
import angleGamesCream from "@angleos/brand/angle-games/assets/logo/svg/angle-games-horizontal-cream.svg?raw";
import angleGamesDusk from "@angleos/brand/angle-games/assets/logo/svg/angle-games-horizontal-dusk.svg?raw";
import { OG_SIZE, svgDataUri, type ImageSize, type OgBackgroundArt, type OgLogo, type OgTheme } from "../src/og/index.js";

export type StoryThemeName = "neutral" | "angle" | "demo" | "angle-games";
export type StoryScheme = "light" | "dark";

const ANGLE_COLOURWAYS = new Set<OgColourway>(["night", "jet", "castleton", "pear", "silver", "paper"]);

const StoryThemeContext = createContext<{ theme: StoryThemeName; scheme: StoryScheme; colourway: string }>({
  theme: "neutral",
  scheme: "light",
  colourway: "default",
});

export function StoryThemeProvider({
  theme,
  scheme,
  colourway = "default",
  children,
}: {
  theme: StoryThemeName;
  scheme: StoryScheme;
  colourway?: string;
  children: React.ReactNode;
}) {
  return <StoryThemeContext.Provider value={{ theme, scheme, colourway }}>{children}</StoryThemeContext.Provider>;
}

export function useStoryTheme() {
  return useContext(StoryThemeContext);
}

// Angle Games' logo for the scheme and its drifting petals, for the motif slot and the OG card: every colour from its
// tokens (@angleos/brand/angle-games), so the stories can't drift from the brand.
const angleGamesLogo = (scheme: StoryScheme) => (scheme === "dark" ? angleGamesDusk : angleGamesCream);
const PETALS = [
  [300, 330, 26, 30],
  [360, 250, 20, -40],
  [250, 390, 18, 70],
  [385, 375, 30, 10],
  [330, 180, 14, -70],
] as const;
const petalsSvg = (fill: string) =>
  PETALS.map(
    ([x, y, len, deg]) =>
      `<path transform="translate(${x} ${y}) rotate(${deg})" d="M0 ${-len}C${len * 0.62} ${-len * 0.45} ${len * 0.62} ${len * 0.45} 0 ${len}C${-len * 0.62} ${len * 0.45} ${-len * 0.62} ${-len * 0.45} 0 ${-len}Z" fill="${fill}"/>`,
  ).join("");

function resolveAngleColourway(scheme: StoryScheme, colourway: string): OgColourway {
  if (ANGLE_COLOURWAYS.has(colourway as OgColourway)) return colourway as OgColourway;
  return scheme === "dark" ? "night" : "paper";
}

/** A brand logo matching the active Storybook theme, passed into SiteHeader / SiteFooter slots. */
export function StoryBrandLogo({ className = "h-5 w-auto" }: { className?: string }) {
  const { theme, scheme, colourway } = useStoryTheme();
  if (theme === "angle") {
    return <Logo colourway={resolveAngleColourway(scheme, colourway)} className={className} />;
  }
  if (theme === "angle-games") {
    return <img src={svgDataUri(angleGamesLogo(scheme))} alt="Angle Games" className={className} />;
  }
  if (theme === "demo") {
    return (
      <span className="inline-flex items-center gap-2 font-display text-base font-semibold tracking-tight text-foreground">
        <svg viewBox="0 0 24 24" className="size-5 text-primary" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <path d="M5 14c3-3 5-3 7 0s4 3 7 0" />
        </svg>
        Saltmarsh
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
      <svg viewBox="0 0 24 24" className="size-5 text-primary" aria-hidden="true" fill="currentColor">
        <rect x="3" y="3" width="8" height="8" rx="1.5" />
        <rect x="13" y="13" width="8" height="8" rx="1.5" opacity="0.55" />
        <rect x="13" y="3" width="8" height="8" rx="1.5" opacity="0.25" />
      </svg>
      Acme UI
    </span>
  );
}

/** Decorative hero/CTA background art matching the active Storybook theme, passed into the `motif` slot. */
export function StoryMotif({ className }: { className?: string }) {
  const { theme, scheme } = useStoryTheme();
  if (theme === "angle") {
    return (
      <Motif
        color={scheme === "dark" ? "pear" : "castleton"}
        peak={scheme === "dark" ? 0.55 : 0.25}
        width={680}
        height={680}
        className={className ?? "absolute right-0 bottom-0 size-[min(70vw,420px)]"}
      />
    );
  }
  if (theme === "angle-games") {
    return (
      <svg
        viewBox="0 0 420 420"
        aria-hidden="true"
        className={className ?? "absolute right-0 bottom-0 size-[min(70vw,420px)] text-primary opacity-20"}
        dangerouslySetInnerHTML={{ __html: petalsSvg("currentColor") }}
      />
    );
  }
  if (theme === "demo") {
    return (
      <svg
        viewBox="0 0 420 420"
        aria-hidden="true"
        className={className ?? "absolute right-0 bottom-0 size-[min(70vw,420px)] text-primary opacity-15"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="360" cy="360" r="110" />
        <circle cx="360" cy="360" r="170" />
        <circle cx="360" cy="360" r="230" />
        <circle cx="360" cy="360" r="290" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 420 420"
      aria-hidden="true"
      className={className ?? "absolute right-0 bottom-0 size-[min(70vw,420px)] text-foreground opacity-[0.07]"}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      {Array.from({ length: 10 }, (_, i) => (
        <line key={i} x1={40 * i} y1="420" x2="420" y2={40 * i} />
      ))}
    </svg>
  );
}

export interface StoryOgPreset {
  size: ImageSize;
  theme: OgTheme;
  logo: OgLogo;
  backgroundArt: OgBackgroundArt;
}

/** OG card preset matching the active Storybook theme and light/dark scheme. */
export function useStoryOgPreset(size: ImageSize = OG_SIZE): StoryOgPreset {
  const { theme, scheme, colourway } = useStoryTheme();
  const scale = size.width / OG_SIZE.width;
  const artSize = Math.round(Math.min(size.height, OG_SIZE.height * scale));

  if (theme === "angle") {
    return ogPreset({ colourway: resolveAngleColourway(scheme, colourway), size });
  }

  if (theme === "angle-games") {
    const dark = scheme === "dark";
    const c = angleGamesThemes[dark ? "dusk" : "cream"].colors;
    const artSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${artSize}" height="${artSize}" viewBox="0 0 420 420" opacity="0.35">${petalsSvg(angleGamesColor(dark ? "petal-300" : "petal-500"))}</svg>`;
    return {
      size,
      theme: {
        background: c.background,
        foreground: c.foreground,
        muted: c["muted-foreground"],
        frameBackground: c.card,
        frameBorder: c.border,
        fontFamily: angleGamesFonts.display,
        bodyFontFamily: angleGamesFonts.sans,
      },
      logo: { src: svgDataUri(angleGamesLogo(scheme)), width: Math.round(320 * scale), height: Math.round(31 * scale), alt: "Angle Games" },
      backgroundArt: { src: svgDataUri(artSvg), width: artSize, height: artSize, position: "bottom-right" },
    };
  }

  if (theme === "demo") {
    const dark = scheme === "dark";
    const bg = dark ? "#241d18" : "#faf5ee";
    const fg = dark ? "#f5ece0" : "#30231b";
    const accent = dark ? "#d98d54" : "#9c4a1a";
    const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 40"><circle cx="18" cy="20" r="14" fill="none" stroke="${accent}" stroke-width="3"/><path d="M8 23c4-4 7-4 10 0s6 4 10 0" fill="none" stroke="${accent}" stroke-width="3"/><text x="44" y="27" fill="${fg}" font-family="Georgia, serif" font-size="24" font-weight="700">Saltmarsh</text></svg>`;
    const artSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${artSize}" height="${artSize}" viewBox="0 0 420 420" opacity="0.22"><g fill="none" stroke="${accent}" stroke-width="2"><circle cx="370" cy="370" r="120"/><circle cx="370" cy="370" r="190"/><circle cx="370" cy="370" r="260"/><circle cx="370" cy="370" r="330"/></g></svg>`;
    return {
      size,
      theme: {
        background: bg,
        foreground: fg,
        muted: dark ? "#c9b8a6" : "#6f5b4b",
        frameBackground: dark ? "#2f2620" : "#efe6da",
        frameBorder: dark ? "#4a3c33" : "#d9cbb8",
        fontFamily: "Georgia, serif",
        bodyFontFamily: "Georgia, serif",
      },
      logo: { src: svgDataUri(logoSvg), width: Math.round(210 * scale), height: Math.round(40 * scale), alt: "Saltmarsh" },
      backgroundArt: { src: svgDataUri(artSvg), width: artSize, height: artSize, position: "bottom-right" },
    };
  }

  const dark = scheme === "dark";
  const bg = dark ? "#141414" : "#ffffff";
  const fg = dark ? "#fafafa" : "#171717";
  const stroke = dark ? "#525252" : "#d4d4d4";
  const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 40"><rect x="2" y="6" width="12" height="12" rx="2" fill="${fg}"/><rect x="18" y="22" width="12" height="12" rx="2" fill="${fg}" opacity="0.55"/><text x="42" y="27" fill="${fg}" font-family="system-ui, sans-serif" font-size="22" font-weight="600">Acme UI</text></svg>`;
  const lines = Array.from({ length: 12 }, (_, i) => `<line x1="${i * 36}" y1="420" x2="420" y2="${i * 36}"/>`).join("");
  const artSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${artSize}" height="${artSize}" viewBox="0 0 420 420" opacity="0.25"><g stroke="${stroke}" stroke-width="2">${lines}</g></svg>`;
  return {
    size,
    theme: {
      background: bg,
      foreground: fg,
      muted: dark ? "#a3a3a3" : "#525252",
      frameBackground: dark ? "#222222" : "#f5f5f5",
      frameBorder: dark ? "#3f3f46" : "#d4d4d8",
      fontFamily: "ui-sans-serif, system-ui, sans-serif",
      bodyFontFamily: "ui-sans-serif, system-ui, sans-serif",
    },
    logo: { src: svgDataUri(logoSvg), width: Math.round(180 * scale), height: Math.round(40 * scale), alt: "Acme UI" },
    backgroundArt: { src: svgDataUri(artSvg), width: artSize, height: artSize, position: "bottom-right" },
  };
}

/** Placeholder SVG captures for Screenshot stories (Storybook wiring, outside library source). */
export const storyMockScreenshots = {
  desktop:
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900"><rect width="1440" height="900" fill="#18181b"/><rect x="48" y="48" width="280" height="804" rx="16" fill="#27272a"/><rect x="360" y="48" width="1032" height="120" rx="16" fill="#27272a"/><rect x="360" y="200" width="1032" height="652" rx="16" fill="#27272a"/></svg>`,
    ),
  mobile:
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 844"><rect width="390" height="844" fill="#18181b"/><rect x="20" y="32" width="350" height="90" rx="16" fill="#27272a"/><rect x="20" y="144" width="350" height="668" rx="16" fill="#27272a"/></svg>`,
    ),
};

/**
 * The placeholder desktop capture written at `width`, labelled with it, so a Screenshot story with `variants` shows
 * which file the browser picked. A blob URL, not a data URI: on a 768 px screen Chromium loaded the 1440 px data URI
 * where it loads the 960 px file from a URL.
 */
export function storyMockScreenshotAt(width: number) {
  const height = Math.round((width * 900) / 1440);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1440 900"><rect width="1440" height="900" fill="#18181b"/><rect x="48" y="48" width="280" height="804" rx="16" fill="#27272a"/><rect x="360" y="48" width="1032" height="120" rx="16" fill="#27272a"/><rect x="360" y="200" width="1032" height="652" rx="16" fill="#27272a"/><text x="872" y="560" fill="#fafafa" font-family="ui-sans-serif, system-ui, sans-serif" font-size="120" text-anchor="middle">${width} px file</text></svg>`;
  return URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
}
