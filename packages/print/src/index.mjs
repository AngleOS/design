// @angleos/print — browser-safe and Node-safe core entry.
// Exports brand adapters, brand-rule and embroidery validation, CMYK colour math, Madeira/Isacord thread matching,
// vector PDF writer, business card and apparel (tee, polo, hat) renderers, and studio mockup SVG templates.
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
  EMBROIDERY_AREAS,
  EMBROIDERY_RULES,
  PRINT_CONTRAST,
  PT_PER_IN,
  PrintBrandRuleError,
  assertApprovedColourway,
  assertCardBrandRules,
  assertClearSpace,
  assertEmbroideryRules,
  assertLogoAndColorRules,
  assertMinLogoWidth,
  assertSafeArea,
  boxesOverlap,
  minLogoWidthPt,
  requiredClearSpacePt,
} from "./rules.mjs";

export {
  ISACORD_THREADS,
  MADEIRA_THREADS,
  THREAD_CHARTS,
  deltaE,
  findBrandPaletteEntry,
  formatThreadListText,
  hexToLab,
  mapBrandPaletteToThreads,
  matchThreadColor,
  resolveThreadChart,
} from "./threads.mjs";

export {
  GARMENT_BLANKS,
  approvedApparelColourways,
  availableApparelLockups,
  renderEmbroideryVariant,
  resolveBrandLogoSvg,
  resolveGarmentHex,
} from "./embroidery.mjs";

export {
  TEE_PLACEMENTS,
  TEE_PRINT_DPI,
  injectPngDpi,
  renderHatEmbroidery,
  renderPoloEmbroidery,
  renderTeePrint,
  resolveTeePlacement,
} from "./apparel.mjs";

export {
  renderHatMockupSvg,
  renderPoloMockupSvg,
  renderTeeMockupSvg,
} from "./apparel-mockup.mjs";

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
