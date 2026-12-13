// Print & Merch / Die-cut stickers: interactive die-cut sticker & sheet studio calling @angleos/print directly
// (the exact same vector renderer the CLI calls), wired to Storybook's toolbar brand switcher.
import { useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import {
  STICKER_DPI,
  STICKER_SHAPES,
  STICKER_SHAPE_SPECS,
  readPngMetadata,
  recommendedCardColourways,
  renderStickerSet,
  renderStickerSheetMockupSvg,
  setPngDpi,
  type PrintColorMode,
  type RenderedSticker,
  type RenderedStickerSet,
  type StickerShapeId,
} from "@angleos/print";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Grid,
  Heading,
  SegmentedControl,
  Skeleton,
  Text,
  VStack,
  Wrap,
} from "../../src/index.js";
import { useStoryTheme } from "../brand-slots.js";
import {
  fontsForStoryBrand,
  loadStoryPrintFonts,
  STORY_PRINT_BRANDS,
  storyThemeToPrintBrand,
  type PrintStoryBrandId,
} from "./brands.js";

type BrandSelection = "toolbar" | PrintStoryBrandId;
type PreviewMode = "sheet" | "shapes" | "proof";

interface StickersStoryArgs {
  brand: BrandSelection;
  colourway: string;
  shape: StickerShapeId;
  colorMode: PrintColorMode;
  view: PreviewMode;
  suppressBrowserDownload?: boolean;
  onDownload?: (payload: { filename: string; bytes: Uint8Array; mime: string }) => void;
}

const PREVIEW_SEGMENTS = [
  { value: "sheet", label: "Sheet" },
  { value: "shapes", label: "All 4 shapes" },
  { value: "proof", label: "Cut proof" },
] as const;

const SHAPE_SEGMENTS = [
  { value: "icon", label: "Icon" },
  { value: "horizontal", label: "Horizontal" },
  { value: "badge", label: "Badge" },
  { value: "motif", label: "Motif" },
] as const;

const COLOR_SEGMENTS = [
  { value: "cmyk", label: "CMYK" },
  { value: "rgb", label: "RGB" },
] as const;

const BRAND_SEGMENTS = [
  { value: "angle", label: "Angle" },
  { value: "angle-games", label: "Angle Games" },
  { value: "saltmarsh", label: "Saltmarsh" },
] as const;

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function formatColourwayLabel(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1);
}

function triggerFileDownload(filename: string, data: Uint8Array | string, mime: string): Uint8Array {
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

/** Rasterizes a trimmed die-cut SVG to a transparent 300 DPI PNG with embedded pHYs DPI metadata. */
async function rasterizeStickerTo300DpiPng(sticker: RenderedSticker): Promise<Uint8Array> {
  const { w, h } = sticker.meta.pngPx;
  const img = new Image();
  img.decoding = "sync";
  const loaded = new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to rasterize sticker SVG"));
  });
  img.src = svgDataUri(sticker.trimmedSvg);
  await loaded;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))), "image/png");
  });
  const raw = new Uint8Array(await blob.arrayBuffer());
  return setPngDpi(raw, STICKER_DPI);
}

function StickerStudio(args: StickersStoryArgs) {
  const { theme, scheme, colourway: toolbarColourway } = useStoryTheme();

  const [prevToolbar, setPrevToolbar] = useState({ theme, scheme, colourway: toolbarColourway });
  const [prevArgsColourway, setPrevArgsColourway] = useState(args.colourway);
  const [brandOverride, setBrandOverride] = useState<PrintStoryBrandId | null>(null);
  const [colourwayChoice, setColourwayChoice] = useState<string | null>(null);
  const [preferToolbarColourway, setPreferToolbarColourway] = useState(false);

  if (
    prevToolbar.theme !== theme ||
    prevToolbar.scheme !== scheme ||
    prevToolbar.colourway !== toolbarColourway
  ) {
    const themeChanged = prevToolbar.theme !== theme;
    setPrevToolbar({ theme, scheme, colourway: toolbarColourway });
    if (themeChanged) setBrandOverride(null);
    setColourwayChoice(null);
    setPreferToolbarColourway(true);
  }
  if (prevArgsColourway !== args.colourway) {
    setPrevArgsColourway(args.colourway);
    setColourwayChoice(null);
    setPreferToolbarColourway(false);
  }

  const activeBrandId: PrintStoryBrandId =
    brandOverride ?? (args.brand === "toolbar" ? storyThemeToPrintBrand(theme) : args.brand);
  const activeBrand = STORY_PRINT_BRANDS[activeBrandId];
  const approvedColourways = recommendedCardColourways(activeBrand);

  const toolbarDefaultColourway = (() => {
    if (!preferToolbarColourway && args.colourway && approvedColourways.includes(args.colourway)) {
      return args.colourway;
    }
    if (activeBrandId === "angle") {
      if (toolbarColourway !== "default" && approvedColourways.includes(toolbarColourway)) return toolbarColourway;
      return scheme === "light" && theme === "angle" ? "paper" : "night";
    }
    if (activeBrandId === "angle-games") {
      return scheme === "light" ? "cream" : "dusk";
    }
    return scheme === "dark" ? "dark" : "light";
  })();

  const activeColourway =
    colourwayChoice && approvedColourways.includes(colourwayChoice) ? colourwayChoice : toolbarDefaultColourway;

  const [selectedShape, setSelectedShape] = useState<StickerShapeId>(args.shape);
  const [colorMode, setColorMode] = useState<PrintColorMode>(args.colorMode);
  const [view, setView] = useState<PreviewMode>(args.view);

  const [fonts, setFonts] = useState<Awaited<ReturnType<typeof loadStoryPrintFonts>> | null>(null);
  const [fontError, setFontError] = useState<string | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string>("");
  const [exportingPng, setExportingPng] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadStoryPrintFonts()
      .then((loaded) => {
        if (!cancelled) setFonts(loaded);
      })
      .catch((err) => {
        if (!cancelled) setFontError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  let renderedSet: RenderedStickerSet | null = null;
  let sheetMockupSvg = "";
  let renderError: string | null = fontError;

  if (fonts && !fontError) {
    try {
      renderedSet = renderStickerSet({
        brand: activeBrand,
        colourway: activeColourway,
        colorMode,
        dpi: STICKER_DPI,
        fonts: fontsForStoryBrand(fonts, activeBrandId),
      });
      const groundHex = activeBrand.colourways[activeColourway]?.groundHex ?? undefined;
      sheetMockupSvg = renderStickerSheetMockupSvg({
        stickers: renderedSet.stickers,
        ...(groundHex ? { groundHex } : {}),
        title: `${activeBrand.name} die-cut sticker sheet mockup`,
      });
    } catch (err) {
      renderError = err instanceof Error ? err.message : String(err);
    }
  }

  const activeSticker = renderedSet?.stickers[selectedShape] ?? null;

  const primaryColourways = approvedColourways.slice(0, 2);
  const displayedColourways = primaryColourways.includes(activeColourway)
    ? primaryColourways
    : [...primaryColourways, activeColourway];
  const colourwaySegments = displayedColourways.map((key) => ({
    value: key,
    label: formatColourwayLabel(key),
  }));

  const handleDownloadPdf = () => {
    if (!activeSticker) return;
    const filename = `${activeSticker.meta.filenameBase}.pdf`;
    const bytes = args.suppressBrowserDownload
      ? activeSticker.pdf
      : triggerFileDownload(filename, activeSticker.pdf, "application/pdf");
    args.onDownload?.({ filename, bytes, mime: "application/pdf" });
    setDownloadStatus(
      `Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB, CutContour spot + layer, ${colorMode.toUpperCase()}, 0.125 in bleed).`,
    );
  };

  const handleDownloadCutSvg = () => {
    if (!activeSticker) return;
    const filename = `${activeSticker.meta.filenameBase}.svg`;
    const bytes = args.suppressBrowserDownload
      ? new TextEncoder().encode(activeSticker.cutSvg)
      : triggerFileDownload(filename, activeSticker.cutSvg, "image/svg+xml");
    args.onDownload?.({ filename, bytes, mime: "image/svg+xml" });
    setDownloadStatus(`Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB, Artwork + CutContour layers).`);
  };

  const handleDownloadPng = async () => {
    if (!activeSticker || exportingPng) return;
    setExportingPng(true);
    try {
      const pngBytes = await rasterizeStickerTo300DpiPng(activeSticker);
      const filename = `${activeSticker.meta.filenameBase}-${STICKER_DPI}dpi.png`;
      if (!args.suppressBrowserDownload) {
        triggerFileDownload(filename, pngBytes, "image/png");
      }
      args.onDownload?.({ filename, bytes: pngBytes, mime: "image/png" });
      setDownloadStatus(
        `Downloaded ${filename} (${activeSticker.meta.pngPx.w} × ${activeSticker.meta.pngPx.h} px, 300 DPI transparent PNG).`,
      );
    } catch (err) {
      setDownloadStatus(`PNG export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadSheetSvg = () => {
    if (!renderedSet || !sheetMockupSvg) return;
    const filename = `${renderedSet.sheetFilenameBase}-sheet-mockup.svg`;
    const bytes = args.suppressBrowserDownload
      ? new TextEncoder().encode(sheetMockupSvg)
      : triggerFileDownload(filename, sheetMockupSvg, "image/svg+xml");
    args.onDownload?.({ filename, bytes, mime: "image/svg+xml" });
    setDownloadStatus(`Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB).`);
  };

  return (
    <VStack gap="lg" className="mx-auto w-full max-w-6xl">
      <VStack gap="xs">
        <Heading level={1} variant="title">
          Die-cut stickers
        </Heading>
        <Text size="body" tone="muted">
          {activeBrand.name} · 4 shapes · CutContour spot &amp; layer · 0.125 in bleed · 300 DPI PNG
        </Text>
      </VStack>

      <Grid columns={{ base: 1, lg: 3 }} gap="lg" className="items-start">
        <VStack gap="md" className="lg:col-span-2">
          <Wrap gap="sm" align="center" justify="between">
            <SegmentedControl
              label="Preview mode"
              value={view}
              segments={PREVIEW_SEGMENTS}
              onValueChange={(v) => setView(v as PreviewMode)}
            />
            <SegmentedControl
              label="Colour mode"
              value={colorMode}
              segments={COLOR_SEGMENTS}
              onValueChange={(v) => setColorMode(v as PrintColorMode)}
            />
          </Wrap>

          {renderError && (
            <Alert variant="destructive">
              <AlertTitle>Cannot render stickers</AlertTitle>
              <AlertDescription>{renderError}</AlertDescription>
            </Alert>
          )}

          {!fonts && !renderError && (
            <Skeleton className="aspect-[16/11] w-full rounded-lg" aria-label="Loading print fonts" />
          )}

          {renderedSet && view === "sheet" && (
            <figure className="overflow-hidden rounded-lg border border-border bg-card">
              <img
                src={svgDataUri(sheetMockupSvg)}
                alt={`${activeBrand.name} four-shape die-cut sticker sheet mockup`}
                data-print-preview="sticker-sheet"
                className="block h-auto w-full"
              />
            </figure>
          )}

          {renderedSet && view === "shapes" && (
            <Grid columns={{ base: 1, sm: 2 }} gap="md">
              {STICKER_SHAPES.map((shapeKey) => {
                const st = renderedSet.stickers[shapeKey];
                if (!st) return null;
                return (
                  <figure key={shapeKey} className="flex flex-col gap-2">
                    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-muted p-4">
                      <img
                        src={svgDataUri(st.trimmedSvg)}
                        alt={`${activeBrand.name} ${st.meta.shapeLabel} die-cut sticker`}
                        data-print-preview={`sticker-${shapeKey}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <figcaption>
                      <Text size="footnote" tone="muted">
                        {st.meta.shapeLabel} · {st.meta.cutIn.w} × {st.meta.cutIn.h} in · {st.meta.pngPx.w} ×{" "}
                        {st.meta.pngPx.h} px at 300 DPI
                      </Text>
                    </figcaption>
                  </figure>
                );
              })}
            </Grid>
          )}

          {renderedSet && view === "proof" && (
            <Grid columns={{ base: 1, sm: 2 }} gap="md">
              {STICKER_SHAPES.map((shapeKey) => {
                const st = renderedSet.stickers[shapeKey];
                if (!st) return null;
                return (
                  <figure key={shapeKey} className="flex flex-col gap-2">
                    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-border bg-card p-4">
                      <img
                        src={svgDataUri(st.proofSvg)}
                        alt={`${activeBrand.name} ${st.meta.shapeLabel} cut-contour proof`}
                        data-print-preview={`sticker-proof-${shapeKey}`}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <figcaption>
                      <Text size="footnote" tone="muted">
                        {st.meta.shapeLabel} · CutContour clearance {st.meta.minClearancePt} pt · 0.125 in bleed
                      </Text>
                    </figcaption>
                  </figure>
                );
              })}
            </Grid>
          )}

          <Wrap gap="xs" align="center">
            <Button onClick={handleDownloadPdf} disabled={!activeSticker}>
              Download CutContour PDF
            </Button>
            <Button variant="outline" onClick={handleDownloadCutSvg} disabled={!activeSticker}>
              CutContour SVG
            </Button>
            <Button variant="outline" onClick={handleDownloadPng} disabled={!activeSticker || exportingPng}>
              300 DPI PNG
            </Button>
            <Button variant="outline" onClick={handleDownloadSheetSvg} disabled={!renderedSet}>
              Sheet mockup SVG
            </Button>
          </Wrap>

          <div role="status" aria-live="polite" className="min-h-5">
            {downloadStatus && (
              <Text size="footnote" tone="muted">
                {downloadStatus}
              </Text>
            )}
          </div>
        </VStack>

        <Card>
          <CardHeader>
            <CardTitle>Brand &amp; export</CardTitle>
          </CardHeader>
          <CardContent>
            <VStack gap="md">
              <VStack gap="xs">
                <Text size="caption" tone="muted">
                  Brand
                </Text>
                <SegmentedControl
                  label="Brand"
                  value={activeBrandId}
                  segments={BRAND_SEGMENTS}
                  onValueChange={(v) => {
                    setBrandOverride(v as PrintStoryBrandId);
                    setColourwayChoice(null);
                  }}
                />
              </VStack>

              <VStack gap="xs">
                <Text size="caption" tone="muted">
                  Colourway
                </Text>
                <SegmentedControl
                  label="Sticker colourway"
                  value={activeColourway}
                  segments={colourwaySegments}
                  onValueChange={(v) => setColourwayChoice(v)}
                />
              </VStack>

              <VStack gap="xs">
                <Text size="caption" tone="muted">
                  Export shape
                </Text>
                <SegmentedControl
                  label="Export shape"
                  value={selectedShape}
                  segments={SHAPE_SEGMENTS}
                  onValueChange={(v) => setSelectedShape(v as StickerShapeId)}
                />
              </VStack>

              {activeSticker && (
                <VStack gap="2xs">
                  <Text size="callout">{STICKER_SHAPE_SPECS[selectedShape].label}</Text>
                  <Text size="footnote" tone="muted">
                    Cut size: {activeSticker.meta.cutIn.w} × {activeSticker.meta.cutIn.h} in (
                    {activeSticker.meta.cutPt.w} × {activeSticker.meta.cutPt.h} pt)
                  </Text>
                  <Text size="footnote" tone="muted">
                    300 DPI raster: {activeSticker.meta.pngPx.w} × {activeSticker.meta.pngPx.h} px
                  </Text>
                  <Text size="footnote" tone="muted">
                    Min cut clearance: {activeSticker.meta.minClearancePt} pt (spot: CutContour)
                  </Text>
                </VStack>
              )}
            </VStack>
          </CardContent>
        </Card>
      </Grid>
    </VStack>
  );
}

const meta = {
  title: "Print & Merch/Die-cut stickers",
  component: StickerStudio,
  parameters: { layout: "padded" },
  args: {
    brand: "toolbar",
    colourway: "",
    shape: "icon",
    colorMode: "cmyk",
    view: "sheet",
  },
  argTypes: {
    brand: {
      control: "inline-radio",
      options: ["toolbar", "angle", "angle-games", "saltmarsh"],
    },
    shape: {
      control: "inline-radio",
      options: ["icon", "horizontal", "badge", "motif"],
    },
    colorMode: { control: "inline-radio", options: ["cmyk", "rgb"] },
    view: { control: "inline-radio", options: ["sheet", "shapes", "proof"] },
    suppressBrowserDownload: { table: { disable: true } },
    onDownload: { table: { disable: true } },
  },
} satisfies Meta<typeof StickerStudio>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: "Angle (Night)",
  play: async ({ canvasElement }) => {
    await waitFor(
      () => {
        const img = canvasElement.querySelector<HTMLImageElement>('img[data-print-preview="sticker-sheet"]');
        expect(img).toBeTruthy();
        expect(img!.src).toMatch(/^data:image\/svg\+xml/);
      },
      { timeout: 10_000 },
    );
  },
};

export const AnglePaper: Story = {
  name: "Angle (Paper)",
  args: { brand: "toolbar", colourway: "paper", view: "sheet" },
};

export const Saltmarsh: Story = {
  name: "Saltmarsh (client)",
  globals: { theme: "demo" },
  args: { brand: "toolbar", colourway: "light", view: "sheet" },
};

export const AngleGames: Story = {
  name: "Angle Games",
  globals: { theme: "angle-games" },
  args: { brand: "toolbar", colourway: "dusk", view: "sheet" },
};

/** Hidden interactive workflow test verifying CutContour PDF, SVG, 300 DPI PNG exports and brand switching. */
export const InteractiveWorkflow: Story = {
  tags: ["!dev"],
  args: { suppressBrowserDownload: true, onDownload: fn() },
  play: async ({ canvas, canvasElement, args }) => {
    await waitFor(
      () => {
        expect(canvasElement.querySelector('img[data-print-preview="sticker-sheet"]')).toBeTruthy();
      },
      { timeout: 10_000 },
    );

    // Switch to Cut proof view and confirm all 4 shapes render.
    await userEvent.click(canvas.getByRole("radio", { name: "Cut proof" }));
    await waitFor(() => {
      for (const shape of STICKER_SHAPES) {
        expect(canvasElement.querySelector(`img[data-print-preview="sticker-proof-${shape}"]`)).toBeTruthy();
      }
    });

    // Switch brand to Saltmarsh and choose Badge shape for deterministic 900×900 300 DPI PNG verification.
    await userEvent.click(canvas.getByRole("radio", { name: "Saltmarsh" }));
    await waitFor(() => {
      expect(canvas.getByRole("radio", { name: "Light" })).toBeTruthy();
      expect(canvas.getByRole("radio", { name: "Dark" })).toBeTruthy();
    });
    await userEvent.click(canvas.getByRole("radio", { name: "Badge" }));

    const spy = args.onDownload as ReturnType<typeof fn>;

    // Download CutContour PDF and inspect actual emitted PDF bytes.
    await userEvent.click(canvas.getByRole("button", { name: "Download CutContour PDF" }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1);
    });
    const pdfCall = spy.mock.calls[0]?.[0] as { filename: string; bytes: Uint8Array; mime: string };
    expect(pdfCall.filename).toMatch(/^saltmarsh-sticker-badge-.*\.pdf$/);
    const pdfText = new TextDecoder("latin1").decode(pdfCall.bytes);
    expect(pdfText.startsWith("%PDF-1.5\n")).toBe(true);
    expect(pdfText).toContain("/Separation /CutContour /DeviceCMYK");
    expect(pdfText).toContain("/Type /OCG /Name (CutContour)");
    expect(pdfText).not.toContain("/Font");

    // Download CutContour SVG and inspect layers + cut path.
    await userEvent.click(canvas.getByRole("button", { name: "CutContour SVG" }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(2);
    });
    const svgCall = spy.mock.calls[1]?.[0] as { filename: string; bytes: Uint8Array; mime: string };
    const svgText = new TextDecoder().decode(svgCall.bytes);
    expect(svgText).toContain('id="CutContour"');
    expect(svgText).toContain('data-cut-contour="true"');

    // Download 300 DPI PNG and verify exact 900×900 px dimensions and embedded 300 DPI pHYs metadata.
    await userEvent.click(canvas.getByRole("button", { name: "300 DPI PNG" }));
    await waitFor(
      () => {
        expect(spy).toHaveBeenCalledTimes(3);
      },
      { timeout: 10_000 },
    );
    const pngCall = spy.mock.calls[2]?.[0] as { filename: string; bytes: Uint8Array; mime: string };
    expect(pngCall.filename).toMatch(/^saltmarsh-sticker-badge-.*-300dpi\.png$/);
    const pngMeta = readPngMetadata(pngCall.bytes);
    expect(pngMeta.width).toBe(900);
    expect(pngMeta.height).toBe(900);
    expect(pngMeta.dpiX).toBe(300);
    expect(pngMeta.dpiY).toBe(300);
  },
};
