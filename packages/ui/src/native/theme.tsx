import { createContext, type ReactNode, useContext } from "react";
import type { ThemeColor } from "../theme.js";

// React Native has no CSS custom properties, so a native app hands its theme to ThemeProvider once, at its root, as
// JS values: the same semantic colours as the web theming contract (src/theme.ts), which a brand's package exports.
// The library names no colour of its own (D-006), so there is no default: a layout component outside a ThemeProvider
// throws. The spacing scale and the type scale aren't the theme's (D-009).

/** The colours the native layout components read. */
export type NativeColor = Extract<
  ThemeColor,
  | "background"
  | "foreground"
  | "card"
  | "card-foreground"
  | "primary"
  | "primary-foreground"
  | "muted-foreground"
  | "destructive"
  | "success"
  | "border"
>;

export interface NativeTheme {
  /** Whether the ground is dark, for the status bar and the system's own controls. */
  scheme?: "light" | "dark";
  /** The theme's colours, by token, as React Native colour strings. Other tokens may come along and are unused. */
  colors: Record<NativeColor, string>;
  /** The base corner, in points: `--radius`. 10 unless set. */
  radius?: number;
}

const ThemeContext = createContext<NativeTheme | undefined>(undefined);

/** Sets the theme every layout component inside it reads: `<ThemeProvider theme={themes.night}>`. */
export function ThemeProvider({ theme, children }: { theme: NativeTheme; children?: ReactNode }) {
  return <ThemeContext value={theme}>{children}</ThemeContext>;
}

/** The theme in force: the nearest ThemeProvider's. */
export function useTheme(): NativeTheme & { radius: number } {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("@angleos/ui: wrap the app in a ThemeProvider, with its brand's theme.");
  return { ...theme, radius: theme.radius ?? 10 };
}
