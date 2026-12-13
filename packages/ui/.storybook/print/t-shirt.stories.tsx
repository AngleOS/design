// Print & Merch / T-shirts: live DTG/DTF tee studio calling @angleos/print directly
// (the exact same vector renderer the CLI calls), wired to Storybook's toolbar brand switcher.
import { useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import {
  TEE_PLACEMENTS,
  approvedApparelColourways,
  availableApparelLockups,
  renderTeeMockupSvg,
  renderTeePrint,
  type ApparelLockup,
  type PrintColorMode,
  type RenderedTeePrint,
  type TeePlacementId,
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
import {
  BRAND_SEGMENTS,
  formatColourwayLabel,
  renderSvgToTransparentPngBytes,
  svgDataUri,
  triggerFileDownload,
} from "./download.js";

type BrandSelection = "toolbar" | PrintStoryBrandId;
type PreviewMode = "mockup" | "artwork";

interface TeeStoryArgs {
  brand: BrandSelection;
  colourway: string;
  placement: TeePlacementId;
  lockup: ApparelLockup;
  colorMode: PrintColorMode;
  view: PreviewMode;
  suppressBrowserDownload?: boolean;
  onDownload?: (payload: { filename: string; bytes: Uint8Array; mime: string }) => void;
}

const PREVIEW_SEGMENTS = [
  { value: "mockup", label: "Tee mockup" },
  { value: "artwork", label: "Print file" },
] as const;

const PLACEMENT_SEGMENTS = [
  { value: "left-chest", label: "Left chest" },
  { value: "full-front", label: "Full front" },
  { value: "back", label: "Back" },
] as const;

const COLOR_SEGMENTS = [
  { value: "rgb", label: "sRGB" },
  { value: "cmyk", label: "CMYK" },
] as const;

function TShirtStudio(args: TeeStoryArgs) {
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
  const approvedColourways = approvedApparelColourways(activeBrand);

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

  const validLockups = availableApparelLockups(activeBrand);
  const [placement, setPlacement] = useState<TeePlacementId>(args.placement);
  const [lockupChoice, setLockupChoice] = useState<ApparelLockup>(args.lockup);
  const activeLockup = validLockups.includes(lockupChoice) ? lockupChoice : validLockups[0];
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

  let rendered: RenderedTeePrint | null = null;
  let mockupSvg = "";
  let renderError: string | null = fontError;

  if (fonts && !fontError) {
    try {
      rendered = renderTeePrint({
        brand: activeBrand,
        colourway: activeColourway,
        placement,
        lockup: activeLockup,
        colorMode,
        fonts: fontsForStoryBrand(fonts, activeBrandId),
      });
      mockupSvg = renderTeeMockupSvg({
        artworkSvg: rendered.svg,
        placement: rendered.meta.placement,
        garmentHex: rendered.meta.garmentHex,
        title: `${activeBrand.name} T-shirt mockup (${rendered.meta.placementLabel})`,
      });
    } catch (err) {
      renderError = err instanceof Error ? err.message : String(err);
    }
  }

  // Show up to 4 primary garment colourways (plus the active toolbar choice if different).
  const baseColourways = approvedColourways.filter((k) => !k.startsWith("mono-")).slice(0, 4);
  const displayedColourways = baseColourways.includes(activeColourway)
    ? baseColourways
    : [...baseColourways, activeColourway];
  const colourwaySegments = displayedColourways.map((key) => ({
    value: key,
    label: formatColourwayLabel(key),
  }));
  const lockupSegments = validLockups.map((key) => ({
    value: key,
    label: formatColourwayLabel(key),
  }));

  const placementSpec = TEE_PLACEMENTS[placement];

  const handleDownloadPng = async () => {
    if (!rendered) return;
    setExportingPng(true);
    try {
      const filename = `${rendered.meta.filenameBase}.png`;
      const bytes = await renderSvgToTransparentPngBytes(rendered.svg, {
        width: rendered.meta.printAreaPx.width,
        height: rendered.meta.printAreaPx.height,
        dpi: rendered.meta.dpi,
      });
      if (!args.suppressBrowserDownload) {
        triggerFileDownload(filename, bytes, "image/png");
      }
      args.onDownload?.({ filename, bytes, mime: "image/png" });
      setDownloadStatus(
        `Downloaded ${filename} (${rendered.meta.printAreaPx.width} × ${rendered.meta.printAreaPx.height} px, 300 DPI transparent PNG).`,
      );
    } catch (err) {
      setDownloadStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!rendered) return;
    const filename = `${rendered.meta.filenameBase}.pdf`;
    const bytes = args.suppressBrowserDownload
      ? rendered.pdf
      : triggerFileDownload(filename, rendered.pdf, "application/pdf");
    args.onDownload?.({ filename, bytes, mime: "application/pdf" });
    setDownloadStatus(
      `Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB, ${colorMode.toUpperCase()} vector PDF).`,
    );
  };

  const handleDownloadSvg = (kind: "artwork" | "mockup") => {
    if (!rendered) return;
    const svg = kind === "artwork" ? rendered.svg : mockupSvg;
    const filename = `${rendered.meta.filenameBase}${kind === "mockup" ? "-mockup" : ""}.svg`;
    const bytes = args.suppressBrowserDownload
      ? new TextEncoder().encode(svg)
      : triggerFileDownload(filename, svg, "image/svg+xml");
    args.onDownload?.({ filename, bytes, mime: "image/svg+xml" });
    setDownloadStatus(`Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB).`);
  };

  return (
    <VStack gap="lg" className="mx-auto w-full max-w-6xl">
      <VStack gap="xs">
        <Heading level={1} variant="title">
          T-shirts
        </Heading>
        <Text size="body" tone="muted">
          {activeBrand.name} · {placementSpec.label} ({placementSpec.widthIn} × {placementSpec.heightIn} in ·{" "}
          {placementSpec.widthPx300} × {placementSpec.heightPx300} px at 300 DPI)
        </Text>
      </VStack>

      <Grid columns={{ base: 1, lg: 3 }} gap="lg" className="items-start">
        <VStack gap="md" className="min-w-0 lg:col-span-2">
          <Wrap gap="sm" align="center" justify="between">
            <SegmentedControl
              label="Preview mode"
              value={view}
              segments={PREVIEW_SEGMENTS}
              onValueChange={(v) => setView(v as PreviewMode)}
            />
            <Wrap gap="xs">
              <SegmentedControl
                label="Placement"
                value={placement}
                segments={PLACEMENT_SEGMENTS}
                onValueChange={(v) => setPlacement(v as TeePlacementId)}
              />
              <SegmentedControl
                label="PDF colour mode"
                value={colorMode}
                segments={COLOR_SEGMENTS}
                onValueChange={(v) => setColorMode(v as PrintColorMode)}
              />
            </Wrap>
          </Wrap>

          {renderError && (
            <Alert variant="destructive">
              <AlertTitle>Cannot render T-shirt print</AlertTitle>
              <AlertDescription>{renderError}</AlertDescription>
            </Alert>
          )}

          {!fonts && !renderError && (
            <Skeleton className="aspect-[4/3] w-full rounded-lg" aria-label="Loading print fonts" />
          )}

          {rendered && view === "mockup" && (
            <figure className="overflow-hidden rounded-lg border border-border bg-card">
              <img
                src={svgDataUri(mockupSvg)}
                alt={`${activeBrand.name} T-shirt ${placementSpec.label.toLowerCase()} mockup`}
                data-print-preview="tee-mockup"
                className="block h-auto w-full"
              />
            </figure>
          )}

          {rendered && view === "artwork" && (
            <figure className="flex flex-col gap-2">
              <div
                className="overflow-hidden rounded-lg border border-border p-6"
                style={{ backgroundColor: rendered.meta.garmentHex }}
              >
                <img
                  src={svgDataUri(rendered.svg)}
                  alt={`${activeBrand.name} transparent print artwork (${placementSpec.label})`}
                  data-print-preview="tee-artwork"
                  className="mx-auto block max-h-[32rem] w-auto"
                />
              </div>
              <figcaption>
                <Text size="footnote" tone="muted">
                  Transparent print canvas ({placementSpec.widthIn} × {placementSpec.heightIn} in) shown over garment{" "}
                  {rendered.meta.garmentHex}.
                </Text>
              </figcaption>
            </figure>
          )}

          <Wrap gap="xs" align="center">
            <Button onClick={handleDownloadPng} disabled={!rendered || exportingPng}>
              {exportingPng ? "Rendering 300 DPI PNG…" : "Download 300 DPI PNG"}
            </Button>
            <Button variant="outline" onClick={handleDownloadPdf} disabled={!rendered}>
              Vector PDF
            </Button>
            <Button variant="outline" onClick={() => handleDownloadSvg("artwork")} disabled={!rendered}>
              Print SVG
            </Button>
            <Button variant="outline" onClick={() => handleDownloadSvg("mockup")} disabled={!rendered}>
              Mockup SVG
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

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Garment &amp; artwork</CardTitle>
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
                  Garment colourway
                </Text>
                <SegmentedControl
                  label="Garment colourway"
                  value={activeColourway}
                  segments={colourwaySegments}
                  onValueChange={(v) => setColourwayChoice(v)}
                />
              </VStack>

              <VStack gap="xs">
                <Text size="caption" tone="muted">
                  Lockup
                </Text>
                <SegmentedControl
                  label="Logo lockup"
                  value={activeLockup}
                  segments={lockupSegments}
                  onValueChange={(v) => setLockupChoice(v as ApparelLockup)}
                />
              </VStack>

              {rendered && (
                <VStack gap="2xs" className="border-t border-border pt-3">
                  <Text size="caption" tone="muted">
                    Production spec
                  </Text>
                  <Text size="footnote" tone="muted">
                    Print area: {rendered.meta.printAreaIn.width} × {rendered.meta.printAreaIn.height} in (
                    {rendered.meta.printAreaPx.width} × {rendered.meta.printAreaPx.height} px)
                  </Text>
                  <Text size="footnote" tone="muted">
                    Garment blank: {rendered.meta.garmentHex} · {rendered.meta.side === "back" ? "Back view" : "Front view"}
                  </Text>
                  <Text size="footnote" tone="muted">
                    Background: transparent alpha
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
  title: "Print & Merch/T-shirts",
  component: TShirtStudio,
  parameters: { layout: "padded" },
  args: {
    brand: "toolbar",
    colourway: "",
    placement: "full-front",
    lockup: "horizontal",
    colorMode: "rgb",
    view: "mockup",
  },
  argTypes: {
    brand: { control: "inline-radio", options: ["toolbar", "angle", "angle-games", "saltmarsh"] },
    placement: { control: "inline-radio", options: ["left-chest", "full-front", "back"] },
    lockup: { control: "inline-radio", options: ["horizontal", "vertical", "icon"] },
    colorMode: { control: "inline-radio", options: ["rgb", "cmyk"] },
    view: { control: "inline-radio", options: ["mockup", "artwork"] },
    suppressBrowserDownload: { table: { disable: true } },
    onDownload: { table: { disable: true } },
  },
} satisfies Meta<typeof TShirtStudio>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: "Angle (Night)",
  play: async ({ canvasElement }) => {
    await waitFor(
      () => {
        const img = canvasElement.querySelector<HTMLImageElement>('img[data-print-preview="tee-mockup"]');
        expect(img).toBeTruthy();
        expect(img!.src).toMatch(/^data:image\/svg\+xml/);
      },
      { timeout: 10_000 },
    );
  },
};

export const AngleBack: Story = {
  name: "Angle (Back)",
  args: { brand: "toolbar", colourway: "night", placement: "back", view: "mockup" },
};

export const Saltmarsh: Story = {
  name: "Saltmarsh (client)",
  globals: { theme: "demo" },
  args: { brand: "toolbar", colourway: "light", placement: "left-chest", view: "mockup" },
};

export const AngleGames: Story = {
  name: "Angle Games",
  globals: { theme: "angle-games" },
  args: { brand: "toolbar", colourway: "dusk", placement: "full-front", view: "mockup" },
};

export const InteractiveWorkflow: Story = {
  tags: ["!dev"],
  args: { suppressBrowserDownload: true, onDownload: fn() },
  play: async ({ canvas, canvasElement, args }) => {
    await waitFor(
      () => {
        expect(canvasElement.querySelector('img[data-print-preview="tee-mockup"]')).toBeTruthy();
      },
      { timeout: 10_000 },
    );

    await userEvent.click(canvas.getByRole("radio", { name: "Left chest" }));
    await expect(canvas.getByText(/1200 × 1200 px at 300 DPI/)).toBeTruthy();

    await userEvent.click(canvas.getByRole("radio", { name: "Back" }));
    await expect(canvas.getByText(/3600 × 4800 px at 300 DPI/)).toBeTruthy();

    await userEvent.click(canvas.getByRole("radio", { name: "Saltmarsh" }));
    await waitFor(() => {
      expect(canvas.getByRole("radio", { name: "Light" })).toBeTruthy();
    });

    await userEvent.click(canvas.getByRole("button", { name: "Vector PDF" }));
    const spy = args.onDownload as ReturnType<typeof fn>;
    expect(spy).toHaveBeenCalledTimes(1);
    const pdf = spy.mock.calls[0]?.[0] as { filename: string; bytes: Uint8Array };
    expect(pdf.filename).toMatch(/^saltmarsh-tee-back-.*\.pdf$/);
    const pdfText = new TextDecoder("latin1").decode(pdf.bytes);
    expect(pdfText.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdfText).not.toContain("/Font");
  },
};
