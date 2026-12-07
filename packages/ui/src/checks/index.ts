// @angleos/ui/checks — Node-only static UX guideline checks and theme verification helpers for consumer test suites.
export { collectSourceFiles } from "./files.js";
export {
  ARBITRARY_SPACING_PX_PATTERN,
  ARBITRARY_TEXT_PX_PATTERN,
  COLOUR_FUNCTION_PATTERN,
  HEX_COLOUR_PATTERN,
  RAW_ERROR_TOAST_PATTERN,
  TAILWIND_PALETTE_PATTERN,
  type RunUiChecksOptions,
  type SourceRuleId,
  checkArbitraryScaleValues,
  checkControlSizeOverrides,
  checkHardCodedColours,
  checkRawErrorToasts,
  findArbitraryScaleValues,
  findControlSizeOverrides,
  findHardCodedColours,
  findRawErrorToasts,
  runUiChecks,
} from "./rules.js";
export {
  type ContrastPair,
  DEFAULT_CONTRAST_PAIRS,
  type RgbaColor,
  type ThemeContrastCheckOptions,
  type ThemeTokenCheckOptions,
  blendOver,
  checkThemeContrast,
  checkThemeTokens,
  contrastRatio,
  parseCssColor,
  parseThemeBlocks,
} from "./theme.js";
export {
  type CheckRuleId,
  type CheckViolation,
  type PathMatcher,
  type SourceCheckOptions,
  assertNoViolations,
  formatViolations,
} from "./types.js";
