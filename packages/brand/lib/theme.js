// The Angle theme for @angleos/ui: every colourway (p. 9) a UI can stand on, as the semantic tokens of the UI
// library's theming contract (packages/ui/README.md). The values are angle-ai's (apps/web/src/app/globals.css), tuned
// there for contrast; npm run build writes them to dist/tokens/theme.css (@angleos/brand/theme.css). The scheme says
// which are dark: the theme's light default is Paper and its dark one Night.
import { palette, scale, scales } from "./brand.js";

const darkCode = {
  "code-keyword": "#FFC9C2",
  "code-string": "#CFE6FF",
  "code-title": "#E6D0FF",
  "code-number": "#BCDCFF",
  "code-attr": "#FFD4A8",
  "code-green": "#C4F5CC",
};

const lightCode = {
  "code-keyword": "#9A0D22",
  "code-string": "#0A3069",
  "code-title": "#5A2FA8",
  "code-number": "#034090",
  "code-attr": "#7A2E00",
  "code-green": "#0B5A26",
};

export const themes = {
  night: {
    scheme: "dark", // the default ground: dark
    colors: {
      background: "#07120F", foreground: "#EEF3EC", sunken: scales.night[700], card: "#0B1C17", "card-foreground": "#EEF3EC",
      popover: "#0C1D18", "popover-foreground": "#EEF3EC", primary: "#E3EF26", "primary-foreground": "#07120F",
      secondary: "#12291F", "secondary-foreground": "#EEF3EC", muted: "#12291F", "muted-foreground": "#A9BDB2",
      accent: "#12291F", "accent-foreground": "#EEF3EC", destructive: "#FF6467", caution: "#FFC35C", success: "#C4F5CC",
      border: "#162E23", input: "#1F3F31", ring: scales.castleton[300],
      sidebar: "#0A1814", "sidebar-foreground": "#EEF3EC", "sidebar-primary": "#E3EF26", "sidebar-primary-foreground": "#07120F",
      "sidebar-accent": "#12291F", "sidebar-accent-foreground": "#EEF3EC", "sidebar-border": "#142A20", "sidebar-ring": scales.castleton[300],
      ...darkCode,
    },
  },
  jet: {
    scheme: "dark", // a softer dark
    colors: {
      background: "#2C2C2C", foreground: "#F2F2F0", sunken: scale(palette.jet.hex)[700], card: "#333333", "card-foreground": "#F2F2F0",
      popover: "#333333", "popover-foreground": "#F2F2F0", primary: "#E3EF26", "primary-foreground": "#07120F",
      secondary: "#3A3A3A", "secondary-foreground": "#F2F2F0", muted: "#3A3A3A", "muted-foreground": "#B0B0AD",
      accent: "#3A3A3A", "accent-foreground": "#F2F2F0", destructive: "#FF9792", caution: "#FFC35C", success: "#C4F5CC",
      border: "#444444", input: "#444444", ring: "#E3EF26",
      sidebar: "#232323", "sidebar-foreground": "#F2F2F0", "sidebar-primary": "#E3EF26", "sidebar-primary-foreground": "#07120F",
      "sidebar-accent": "#383838", "sidebar-accent-foreground": "#F2F2F0", "sidebar-border": "#3A3A3A", "sidebar-ring": "#E3EF26",
      ...darkCode,
    },
  },
  castleton: {
    scheme: "dark", // deep green, dark
    colors: {
      background: "#145237", foreground: "#F4F8F3", sunken: scales.castleton[700], card: "#185C3E", "card-foreground": "#F4F8F3",
      popover: "#185C3E", "popover-foreground": "#F4F8F3", primary: "#E3EF26", "primary-foreground": "#07120F",
      secondary: "#1D6646", "secondary-foreground": "#F4F8F3", muted: "#1D6646", "muted-foreground": "#BCD7C8",
      accent: "#1D6646", "accent-foreground": "#F4F8F3", destructive: "#FFD9D3", caution: "#FFD27A", success: "#C4F5CC",
      border: "#26714F", input: "#26714F", ring: "#E3EF26",
      sidebar: "#0F4129", "sidebar-foreground": "#F4F8F3", "sidebar-primary": "#E3EF26", "sidebar-primary-foreground": "#07120F",
      "sidebar-accent": "#1A5A3D", "sidebar-accent-foreground": "#F4F8F3", "sidebar-border": "#1D5F41", "sidebar-ring": "#E3EF26",
      ...darkCode,
    },
  },
  pear: {
    scheme: "light", // Pear as ground, light
    colors: {
      background: "#EDF47A", foreground: "#07120F", sunken: "#DCE645", card: "#F4F8B8", "card-foreground": "#07120F",
      popover: "#F7FAD0", "popover-foreground": "#07120F", primary: "#07120F", "primary-foreground": "#E3EF26",
      secondary: "#E1EA52", "secondary-foreground": "#07120F", muted: "#E1EA52", "muted-foreground": "#3B4310",
      accent: "#E1EA52", "accent-foreground": "#07120F", destructive: "#A3120B", caution: "#7A4300", success: "#0B5A26",
      border: "#C3CE1D", input: "#C3CE1D", ring: "#145237",
      sidebar: "#E3EF26", "sidebar-foreground": "#07120F", "sidebar-primary": "#07120F", "sidebar-primary-foreground": "#E3EF26",
      "sidebar-accent": "#D2DE1A", "sidebar-accent-foreground": "#07120F", "sidebar-border": "#C3CE1D", "sidebar-ring": "#145237",
      ...lightCode,
    },
  },
  silver: {
    scheme: "light", // neutral grey, light
    colors: {
      background: "#D4D4D4", foreground: "#1A1A1A", sunken: "#C0C0C0", card: "#DEDEDE", "card-foreground": "#1A1A1A",
      popover: "#E6E6E6", "popover-foreground": "#1A1A1A", primary: "#2C2C2C", "primary-foreground": "#E3EF26",
      secondary: "#C4C4C4", "secondary-foreground": "#1A1A1A", muted: "#C4C4C4", "muted-foreground": "#434343",
      accent: "#C4C4C4", "accent-foreground": "#1A1A1A", destructive: "#9C0F08", caution: "#6E3C00", success: "#0B5A26",
      border: "#B2B2B2", input: "#B2B2B2", ring: "#145237",
      sidebar: "#C8C8C8", "sidebar-foreground": "#1A1A1A", "sidebar-primary": "#2C2C2C", "sidebar-primary-foreground": "#E3EF26",
      "sidebar-accent": "#BABABA", "sidebar-accent-foreground": "#1A1A1A", "sidebar-border": "#B2B2B2", "sidebar-ring": "#145237",
      ...lightCode,
    },
  },
  paper: {
    scheme: "light", // white: the light theme
    colors: {
      background: "#FFFFFF", foreground: "#07120F", sunken: "#EEF2ED", card: "#FFFFFF", "card-foreground": "#07120F",
      popover: "#FFFFFF", "popover-foreground": "#07120F", primary: "#145237", "primary-foreground": "#FFFFFF",
      secondary: "#F1F4F0", "secondary-foreground": "#07120F", muted: "#F1F4F0", "muted-foreground": "#56665E",
      accent: "#F1F4F0", "accent-foreground": "#07120F", destructive: "#C5000A", caution: "#8A4B00", success: "#0B5A26",
      border: "#E1E6DF", input: "#E1E6DF", ring: "#145237",
      sidebar: "#F6F8F5", "sidebar-foreground": "#07120F", "sidebar-primary": "#145237", "sidebar-primary-foreground": "#FFFFFF",
      "sidebar-accent": "#EAEFE8", "sidebar-accent-foreground": "#07120F", "sidebar-border": "#E1E6DF", "sidebar-ring": "#145237",
      ...lightCode,
    },
  },
};

// Data, not the theme: the same in every colourway.
export const chartColors = ["oklch(0.87 0 0)", "oklch(0.556 0 0)", "oklch(0.439 0 0)", "oklch(0.371 0 0)", "oklch(0.269 0 0)"];
export const radius = "0.625rem";
