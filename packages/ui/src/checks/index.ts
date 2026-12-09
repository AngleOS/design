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
  checkRawElements,
  checkRawErrorToasts,
  checkSpacingClasses,
  findArbitraryScaleValues,
  findControlSizeOverrides,
  findHardCodedColours,
  findRawErrorToasts,
  runUiChecks,
} from "./rules.js";
export {
  ADVISORY_EXTENSIONS,
  ADVISORY_RULES,
  type AdvisoryRuleId,
  findAdvisoryIssues,
  isSpacingClass,
} from "./layout.js";
export { formatMarkdownSummary, type MarkdownSummaryOptions } from "./summary.js";
export {
  type ContrastMeasurement,
  type ContrastPair,
  DEFAULT_CONTRAST_PAIRS,
  type RgbaColor,
  type ThemeContrastCheckOptions,
  type ThemeContrastMeasureOptions,
  type ThemeTokenCheckOptions,
  blendOver,
  checkThemeContrast,
  checkThemeTokens,
  contrastRatio,
  measureThemeContrast,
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
