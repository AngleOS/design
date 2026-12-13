// @angleos/print — browser-safe and Node-safe core entry.
// Exports brand adapters, brand-rule validation, CMYK colour math, vector PDF writer,
// business card renderer, and studio desk mockup SVG template.
export { ttfFonts as printFontUrls } from "@angleos/brand/fonts";

export {
  CALIBRATED_CMYK,
  contrast,
  hexToCmyk,
  hexToRgbUnit,
  isDarkHex,
  luminance,
  mixHex,
  normalizeHex,
  rgb,
  rgbToHex,
} from "./color.mjs";

export {
  CSS_PX_TO_PT,
  PRINT_CONTRAST,
  PrintBrandRuleError,
  assertApprovedColourway,
  assertCardBrandRules,
  assertClearSpace,
  assertLogoAndColorRules,
  assertMinLogoWidth,
  assertSafeArea,
  boxesOverlap,
  minLogoWidthPt,
  requiredClearSpacePt,
} from "./rules.mjs";

export {
  angleGamesPrintBrand,
  anglePrintBrand,
  defaultCardColourway,
  recommendedCardColourways,
  resolveCardColors,
} from "./brands.mjs";

export {
  CARD_BLEED_PT,
  CARD_CROP_GUTTER_PT,
  CARD_SAFE_INSET_PT,
  CARD_SIZES,
  normalizePerson,
  renderBusinessCard,
  resolveCardSize,
} from "./card.mjs";

export { renderCardDeskMockupSvg } from "./mockup.mjs";
export { writeVectorPdf } from "./pdf.mjs";
export {
  commandsToSvgPath,
  measureTextWidth,
  outlineText,
  parseSvgPathData,
  parseSvgToVectorShapes,
} from "./svg-vector.mjs";
