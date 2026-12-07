// @angleos/ui/og: brand-agnostic Satori / next/og card & framed screenshot builders.
export { createOgCard, OgCard, type OgCardProps } from "./og-card.js";
export { createOgFramedShot, OgFramedShot, type OgFramedShotProps } from "./og-framed-shot.js";
export type {
  ImageSize,
  OgBackgroundArt,
  OgLogo,
  OgTheme,
  ShotFrame,
  ShotFrameKind,
} from "./types.js";
export {
  deviceBorder,
  drawableTitle,
  type DrawableTitleOptions,
  HEADLINE_LINE_HEIGHT,
  OG_SIZE,
  SOCIAL_SIZES,
  svgDataUri,
  windowBarHeight,
} from "./utils.js";
