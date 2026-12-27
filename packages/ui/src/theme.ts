// The theming contract: the CSS custom properties a theme sets for @angleos/ui (README.md, "Theming"). Components
// read nothing else, so any brand's theme that sets these restyles the whole library.

/** Colours, mostly pairs: a surface (`card`) and the text on it (`card-foreground`). `.dark` sets them again. */
export const themeColors = [
  "background", "foreground",
  "sunken",
  "card", "card-foreground",
  "popover", "popover-foreground",
  "primary", "primary-foreground",
  "secondary", "secondary-foreground",
  "muted", "muted-foreground",
  "accent", "accent-foreground",
  "destructive",
  "caution",
  "success",
  "border", "input", "ring",
  "chart-1", "chart-2", "chart-3", "chart-4", "chart-5",
  "sidebar", "sidebar-foreground",
  "sidebar-primary", "sidebar-primary-foreground",
  "sidebar-accent", "sidebar-accent-foreground",
  "sidebar-border", "sidebar-ring",
  "code-keyword", "code-string", "code-title", "code-number", "code-attr", "code-green",
] as const;

/** Every token: the colours, the base corner radius (the rest of the radius scale derives from it) and the fonts. */
export const themeTokens = [...themeColors, "radius", "font-sans", "font-mono", "font-display"] as const;

export type ThemeColor = (typeof themeColors)[number];
export type ThemeToken = (typeof themeTokens)[number];

/** A theme's values, by token: `--primary` is `theme.primary`. The light (`:root`) theme sets every token. */
export type Theme = Record<ThemeToken, string>;
/** The dark (`.dark`) theme: the colours again. Anything it leaves out carries over: the chart colours may (they
 * encode data, not the theme), and the radius and fonts do. */
export type DarkTheme = Partial<Record<ThemeColor, string>>;
