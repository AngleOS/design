import { createElement, type ReactElement } from "react";
import type { ImageSize, OgBackgroundArt, OgLogo, OgTheme } from "./types.js";
import { OG_SIZE } from "./utils.js";

export interface OgCardProps {
  theme: OgTheme;
  /** Optional brand logo positioned at the top-left. */
  logo?: OgLogo;
  /** Optional decorative background artwork (e.g. a brand's corner motif). */
  backgroundArt?: OgBackgroundArt;
  /** Short headline rendered in the display font at the bottom-left (scaled from 1200×630). */
  title?: string;
  /** Longer statement/quote rendered in the body font beneath the logo (auto-scales for long sentences). */
  statement?: string;
  /** Optional small eyebrow text rendered above `title`. */
  eyebrow?: string;
  /** Optional subtitle rendered below `title` in muted colour. */
  subtitle?: string;
  /** Transform `title` to uppercase (defaults to `true`). */
  uppercaseTitle?: boolean;
  /** Output dimensions in pixels (defaults to 1200×630). */
  size?: ImageSize;
}

/**
 * Satori / `next/og`-compatible Open Graph and social card layout using inline flexbox styles only.
 * Pass the returned element directly into `new ImageResponse(<OgCard ... />, { width, height, fonts })`,
 * or render it directly in a browser/Storybook preview.
 */
export function OgCard({
  theme,
  logo,
  backgroundArt,
  title,
  statement,
  eyebrow,
  subtitle,
  uppercaseTitle = true,
  size = OG_SIZE,
}: OgCardProps): ReactElement {
  const scale = size.width / OG_SIZE.width;
  const isStatement = Boolean(statement && !title);
  const fontFamily = isStatement ? (theme.bodyFontFamily ?? theme.fontFamily) : theme.fontFamily;
  const artPosition =
    backgroundArt?.position === "cover"
      ? { position: "absolute" as const, top: 0, left: 0, width: "100%", height: "100%" }
      : { position: "absolute" as const, right: 0, bottom: 0 };

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: isStatement ? "flex-start" : "space-between",
        width: size.width,
        height: size.height,
        padding: Math.round(72 * scale),
        background: theme.background,
        color: theme.foreground,
        fontFamily,
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      {backgroundArt && (
        <img
          src={backgroundArt.src}
          width={backgroundArt.width}
          height={backgroundArt.height}
          alt=""
          style={artPosition}
        />
      )}
      {logo && (
        <div style={{ display: "flex", alignItems: "center", position: "relative" }}>
          <img src={logo.src} width={logo.width} height={logo.height} alt={logo.alt ?? ""} />
        </div>
      )}
      {isStatement && statement ? (
        <div
          style={{
            position: "relative",
            display: "flex",
            maxWidth: size.width - Math.round(200 * scale),
            marginTop: Math.round(72 * scale),
            fontSize: Math.round((statement.length > 120 ? 40 : 56) * scale),
            lineHeight: 1.3,
          }}
        >
          {statement}
        </div>
      ) : (
        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: Math.round(16 * scale) }}>
          {eyebrow && (
            <div
              style={{
                display: "flex",
                fontFamily: theme.bodyFontFamily ?? theme.fontFamily,
                fontSize: Math.round(22 * scale),
                color: theme.muted ?? theme.foreground,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              {eyebrow}
            </div>
          )}
          {title && (
            <div
              style={{
                display: "flex",
                maxWidth: size.width - Math.round(360 * scale),
                fontSize: Math.round(52 * scale),
                lineHeight: 1.3,
                textTransform: uppercaseTitle ? "uppercase" : "none",
              }}
            >
              {title}
            </div>
          )}
          {subtitle && (
            <div
              style={{
                display: "flex",
                maxWidth: size.width - Math.round(320 * scale),
                fontFamily: theme.bodyFontFamily ?? theme.fontFamily,
                fontSize: Math.round(26 * scale),
                lineHeight: 1.4,
                color: theme.muted ?? theme.foreground,
              }}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Function helper returning an `<OgCard />` element for `new ImageResponse(createOgCard(...), ...)`. */
export function createOgCard(props: OgCardProps): ReactElement {
  return createElement(OgCard, props);
}
