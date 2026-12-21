// @angleos/print — browser-safe and Node-safe core entry.
// Exports brand adapters, brand-rule and embroidery validation, CMYK colour math, Madeira/Isacord thread matching,
// vector PDF writer, business card, apparel (tee, polo, hat), and die-cut sticker renderers, contour geometry,
// PNG DPI helpers, and studio mockup SVG templates.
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
  assertCutContour,
  assertEmbroideryRules,
  assertLogoAndColorRules,
  assertMinLogoWidth,
  assertSafeArea,
  assertStickerBrandRules,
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
  GARMENT_BLANK_CATALOG,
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
