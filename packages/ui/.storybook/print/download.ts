// Shared Storybook browser helpers for Print & Merch stories: SVG data URIs,
// file download triggers, and offscreen-canvas 300 DPI transparent PNG rendering.
import { injectPngDpi } from "@angleos/print";

export const BRAND_SEGMENTS = [
  { value: "angle", label: "Angle" },
  { value: "angle-games", label: "Angle Games" },
  { value: "saltmarsh", label: "Saltmarsh" },
] as const;

export function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function formatColourwayLabel(key: string): string {
  return key
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function triggerFileDownload(filename: string, data: Uint8Array | string, mime: string): Uint8Array {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return bytes;
}

/**
 * Renders a standalone SVG to a transparent RGBA PNG in the browser at exact `(width, height)` pixels
 * and embeds a `pHYs` DPI chunk (default 300 DPI) matching the CLI output.
 */
export async function renderSvgToTransparentPngBytes(
  svg: string,
  { width, height, dpi = 300 }: { width: number; height: number; dpi?: number },
): Promise<Uint8Array> {
  const img = new Image();
  img.decoding = "sync";
  const loaded = new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to rasterize SVG artwork in browser"));
  });
  img.src = svgDataUri(svg);
  await loaded;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Canvas failed to encode PNG");
  const raw = new Uint8Array(await blob.arrayBuffer());
  return injectPngDpi(raw, dpi);
}
