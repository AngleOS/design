// @angleos/print — browser-safe and Node-safe core entry.
// Exports brand adapters, brand-rule validation, CMYK colour math, vector PDF writer,
// business card renderer, die-cut sticker renderer, contour geometry, PNG DPI helper, and mockup SVG templates.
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
  assertCutContour,
  assertLogoAndColorRules,
  assertMinLogoWidth,
  assertSafeArea,
  assertStickerBrandRules,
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

export {
  CUT_CONTOUR_CMYK,
  CUT_CONTOUR_HEX,
  CUT_CONTOUR_SPOT_NAME,
  CUT_CONTOUR_STROKE_PT,
  STICKER_BLEED_PT,
  STICKER_DPI,
  STICKER_MEDIA_GUTTER_PT,
  STICKER_SAFE_MARGIN_PT,
  STICKER_SHAPES,
  STICKER_SHAPE_SPECS,
  renderSticker,
  renderStickerSet,
  resolveStickerShape,
} from "./sticker.mjs";

export {
  chamferedRoundedRectCore,
  circleContourCommands,
  collectArtworkPoints,
  convexHull,
  measureCutContourClearance,
  offsetConvexPolygon,
  pointsBbox,
  roundedRectCore,
  sampleCommands,
} from "./contour.mjs";

export { readPngMetadata, setPngDpi } from "./png-dpi.mjs";

export { renderCardDeskMockupSvg, renderStickerSheetMockupSvg } from "./mockup.mjs";
export { writeVectorPdf } from "./pdf.mjs";
export {
  commandsToSvgPath,
  measureTextWidth,
  outlineText,
  parseSvgPathData,
  parseSvgToVectorShapes,
} from "./svg-vector.mjs";
