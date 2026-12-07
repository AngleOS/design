// @angleos/ui: the components, UX helpers, `cn`, and the theming contract. CSS: @angleos/ui/styles.css (the Tailwind
// layer every app imports) and a theme, @angleos/ui/themes/neutral.css or the app's own.
export { Button, buttonVariants } from "./components/button.js";
export { VisibleViewport } from "./components/visible-viewport.js";
export {
  DEFAULT_ERROR_MESSAGE,
  type FormatUserErrorOptions,
  LOCAL_SERVICE_UNREACHABLE_MESSAGE,
  OFFLINE_MESSAGE,
  formatUserError,
  isNetworkError,
} from "./lib/user-error.js";
export { cn } from "./lib/utils.js";
export { SMALLEST_KEYBOARD_PX, type VisibleLayout, visibleLayout } from "./lib/visible-layout.js";
export { type DarkTheme, type Theme, type ThemeColor, type ThemeToken, themeColors, themeTokens } from "./theme.js";
