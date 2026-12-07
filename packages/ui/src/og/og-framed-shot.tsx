import { createElement, type ReactElement } from "react";
import type { OgBackgroundArt, OgLogo, OgTheme, ShotFrame } from "./types.js";
import { deviceBorder, HEADLINE_LINE_HEIGHT, svgDataUri, windowBarHeight } from "./utils.js";

function windowDots(fill: string): string {
  return svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 68 14"><circle cx="7" cy="7" r="7" fill="${fill}" fill-opacity="0.45"/><circle cx="34" cy="7" r="7" fill="${fill}" fill-opacity="0.45"/><circle cx="61" cy="7" r="7" fill="${fill}" fill-opacity="0.45"/></svg>`,
  );
}

function captionButtons(stroke: string): string {
  return svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 92 12" fill="none" stroke="${stroke}" stroke-width="1"><path d="M0 6h12"/><rect x="40.5" y="0.5" width="11" height="11"/><path d="M80 0l12 12M92 0L80 12"/></svg>`,
  );
}

export interface OgFramedShotProps {
  theme: OgTheme;
  /** Optional brand logo centered at the top. */
  logo?: OgLogo;
  /** Optional decorative background artwork placed in the bottom-right corner. */
  backgroundArt?: OgBackgroundArt;
  /** Short headline centered above the framed screenshot. */
  headline: string;
  /** Screenshot image source (typically a base64 `data:image/png;base64,...` URI). */
  captureSrc: string;
  /** Dimensions and platform chrome configuration. */
  frame: ShotFrame;
  /** Transform `headline` to uppercase (defaults to `true`). */
  uppercaseHeadline?: boolean;
}

/**
 * Satori / `next/og`-compatible framed device screenshot (macOS, Windows, or iPhone) beneath a logo and headline.
 */
export function OgFramedShot({
  theme,
  logo,
  backgroundArt,
  headline,
  captureSrc,
  frame,
  uppercaseHeadline = true,
}: OgFramedShotProps): ReactElement {
  const { width, height } = frame.size;
  const isPhone = frame.kind === "iphone";
  const barHeight = windowBarHeight(frame);
  const borderWidth = deviceBorder(frame);
  const frameBg = theme.frameBackground ?? theme.background;
  const frameBorder = theme.frameBorder ?? theme.muted ?? theme.foreground;
  const isMac = frame.kind === "macos";

  const barIcon = isMac
    ? { src: windowDots(theme.muted ?? theme.foreground), width: barHeight * 1.4, height: (barHeight * 1.4 * 14) / 68 }
    : { src: captionButtons(theme.foreground), width: barHeight * 1.8, height: (barHeight * 1.8 * 12) / 92 };

  const deviceStyle = isPhone
    ? { border: `${borderWidth}px solid ${frameBg}`, borderRadius: frame.capture.width * 0.13 }
    : {
        border: `${borderWidth}px solid ${frameBorder}`,
        borderRadius: isMac ? frame.capture.width * 0.012 : 0,
      };

  const scaledLogo = logo
    ? {
        ...logo,
        height: frame.logoHeight,
        width: Math.round((logo.width / logo.height) * frame.logoHeight),
      }
    : undefined;

  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-between",
        width,
        height,
        padding: frame.padding,
        background: theme.background,
        color: theme.foreground,
        fontFamily: theme.fontFamily,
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
          style={{ position: "absolute", right: 0, bottom: 0 }}
        />
      )}
      {scaledLogo && (
        <img
          src={scaledLogo.src}
          width={scaledLogo.width}
          height={scaledLogo.height}
          alt={scaledLogo.alt ?? ""}
          style={{ position: "relative" }}
        />
      )}
      <div
        style={{
          position: "relative",
          display: "flex",
          textAlign: "center",
          fontSize: frame.headlineSize,
          lineHeight: HEADLINE_LINE_HEIGHT,
          textTransform: uppercaseHeadline ? "uppercase" : "none",
        }}
      >
        {headline}
      </div>
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          background: theme.background,
          ...deviceStyle,
        }}
      >
        {!isPhone && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: isMac ? "flex-start" : "flex-end",
              height: barHeight,
              padding: `0 ${barHeight * 0.45}px`,
              background: frameBg,
            }}
          >
            <img src={barIcon.src} width={barIcon.width} height={barIcon.height} alt="" />
          </div>
        )}
        <img src={captureSrc} width={frame.capture.width} height={frame.capture.height} alt="" />
      </div>
    </div>
  );
}

/** Function helper returning an `<OgFramedShot />` element for `new ImageResponse(createOgFramedShot(...), ...)`. */
export function createOgFramedShot(props: OgFramedShotProps): ReactElement {
  return createElement(OgFramedShot, props);
}
