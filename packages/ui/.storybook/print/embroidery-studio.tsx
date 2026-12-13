// Shared embroidery studio component for Storybook Print & Merch (Polos & Hats),
// calling @angleos/print's renderEmbroideryVariant + garment mockup templates directly.
import { useEffect, useState } from "react";
import {
  approvedApparelColourways,
  availableApparelLockups,
  renderEmbroideryVariant,
  renderHatMockupSvg,
  renderPoloMockupSvg,
  type ApparelLockup,
  type EmbroideryProductId,
  type RenderedEmbroideryVariant,
  type ThreadChartId,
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
import { BRAND_SEGMENTS, formatColourwayLabel, svgDataUri, triggerFileDownload } from "./download.js";

export type EmbroideryBrandSelection = "toolbar" | PrintStoryBrandId;
export type EmbroideryPreviewMode = "mockup" | "artwork";

export interface EmbroideryStoryArgs {
  product: EmbroideryProductId;
  brand: EmbroideryBrandSelection;
  colourway: string;
  lockup: ApparelLockup;
  threadChart: ThreadChartId;
  view: EmbroideryPreviewMode;
  suppressBrowserDownload?: boolean;
  onDownload?: (payload: { filename: string; bytes: Uint8Array; mime: string }) => void;
}

const CHART_SEGMENTS = [
  { value: "madeira", label: "Madeira" },
  { value: "isacord", label: "Isacord" },
] as const;

export function EmbroideryStudio(args: EmbroideryStoryArgs) {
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
  const [lockupChoice, setLockupChoice] = useState<ApparelLockup>(args.lockup);
  const activeLockup = validLockups.includes(lockupChoice) ? lockupChoice : validLockups[0];
  const [threadChart, setThreadChart] = useState<ThreadChartId>(args.threadChart);
  const [view, setView] = useState<EmbroideryPreviewMode>(args.view);

  const [fonts, setFonts] = useState<Awaited<ReturnType<typeof loadStoryPrintFonts>> | null>(null);
  const [fontError, setFontError] = useState<string | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string>("");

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

  let rendered: RenderedEmbroideryVariant | null = null;
  let mockupSvg = "";
  let renderError: string | null = fontError;

  if (fonts && !fontError) {
    try {
      rendered = renderEmbroideryVariant({
        brand: activeBrand,
        product: args.product,
        colourway: activeColourway,
        lockup: activeLockup,
        threadChart,
        fonts: fontsForStoryBrand(fonts, activeBrandId),
      });
      mockupSvg =
        args.product === "hat"
          ? renderHatMockupSvg({
              artworkSvg: rendered.svg,
              garmentHex: rendered.meta.garmentHex,
              title: `${activeBrand.name} hat embroidery mockup`,
            })
          : renderPoloMockupSvg({
              artworkSvg: rendered.svg,
              garmentHex: rendered.meta.garmentHex,
              title: `${activeBrand.name} polo embroidery mockup`,
            });
    } catch (err) {
      renderError = err instanceof Error ? err.message : String(err);
    }
  }

  // Lead with solid flagship colourways + 1 mono option for single-thread Printful-15 embroidery.
  const solidTop = approvedColourways.filter((k) => !k.startsWith("mono-")).slice(0, 3);
  const firstMono = approvedColourways.find((k) => k.startsWith("mono-"));
  const baseColourways = firstMono ? [...solidTop, firstMono] : solidTop;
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

  const isHat = args.product === "hat";
  const previewSegments = [
    { value: "mockup", label: isHat ? "Hat mockup" : "Polo mockup" },
    { value: "artwork", label: "Embroidery file" },
  ] as const;

  const handleDownloadPdf = () => {
    if (!rendered) return;
    const filename = `${rendered.meta.filenameBase}-embroidery.pdf`;
    const bytes = args.suppressBrowserDownload
      ? rendered.pdf
      : triggerFileDownload(filename, rendered.pdf, "application/pdf");
    args.onDownload?.({ filename, bytes, mime: "application/pdf" });
    setDownloadStatus(
      `Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB, 2-page digitizer PDF with ${rendered.threads.length} thread${rendered.threads.length === 1 ? "" : "s"}).`,
    );
  };

  const handleDownloadSvg = (kind: "embroidery" | "mockup") => {
    if (!rendered) return;
    const svg = kind === "embroidery" ? rendered.svg : mockupSvg;
    const filename = `${rendered.meta.filenameBase}-${kind}.svg`;
    const bytes = args.suppressBrowserDownload
      ? new TextEncoder().encode(svg)
      : triggerFileDownload(filename, svg, "image/svg+xml");
    args.onDownload?.({ filename, bytes, mime: "image/svg+xml" });
    setDownloadStatus(`Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB).`);
  };

  const handleDownloadThreads = (fmt: "txt" | "json") => {
    if (!rendered) return;
    const content = fmt === "json" ? rendered.threadListJson + "\n" : rendered.threadListText;
    const mime = fmt === "json" ? "application/json" : "text/plain";
    const filename = `${rendered.meta.filenameBase}-threads.${fmt}`;
    const bytes = args.suppressBrowserDownload
      ? new TextEncoder().encode(content)
      : triggerFileDownload(filename, content, mime);
    args.onDownload?.({ filename, bytes, mime });
    setDownloadStatus(`Downloaded ${filename} (${rendered.meta.threadChartLabel}).`);
  };

  return (
    <VStack gap="lg" className="mx-auto w-full max-w-6xl">
      <VStack gap="xs">
        <Heading level={1} variant="title">
          {isHat ? "Hats" : "Polos"}
        </Heading>
        <Text size="body" tone="muted">
          {activeBrand.name} · {isHat ? "Front panel (4.5 × 2.25 in hoop)" : "Left chest (4 × 4 in hoop)"} · flat 1–3
          thread embroidery · vector SVG/PDF for digitizer
        </Text>
      </VStack>

      <Grid columns={{ base: 1, lg: 3 }} gap="lg" className="items-start">
        <VStack gap="md" className="min-w-0 lg:col-span-2">
          <Wrap gap="sm" align="center" justify="between">
            <SegmentedControl
              label="Preview mode"
              value={view}
              segments={previewSegments}
              onValueChange={(v) => setView(v as EmbroideryPreviewMode)}
            />
            <SegmentedControl
              label="Thread chart"
              value={threadChart}
              segments={CHART_SEGMENTS}
              onValueChange={(v) => setThreadChart(v as ThreadChartId)}
            />
          </Wrap>

          {renderError && (
            <Alert variant="destructive">
              <AlertTitle>Cannot render embroidery variant</AlertTitle>
              <AlertDescription>{renderError}</AlertDescription>
            </Alert>
          )}

          {!fonts && !renderError && (
            <Skeleton className="aspect-[4/3] w-full rounded-lg" aria-label="Loading embroidery fonts" />
          )}

          {rendered && view === "mockup" && (
            <figure className="overflow-hidden rounded-lg border border-border bg-card">
              <img
                src={svgDataUri(mockupSvg)}
                alt={`${activeBrand.name} ${isHat ? "hat" : "polo"} embroidery mockup`}
                data-print-preview={`${args.product}-mockup`}
                className="block h-auto w-full"
              />
            </figure>
          )}

          {rendered && view === "artwork" && (
            <figure className="flex flex-col gap-2">
              <div
                className="overflow-hidden rounded-lg border border-border p-8"
                style={{ backgroundColor: rendered.meta.garmentHex }}
              >
                <img
                  src={svgDataUri(rendered.svg)}
                  alt={`${activeBrand.name} flat embroidery artwork for digitizer`}
                  data-print-preview={`${args.product}-artwork`}
                  className="mx-auto block max-h-96 w-auto"
                />
              </div>
              <figcaption>
                <Text size="footnote" tone="muted">
                  Flat digitizer vector ({rendered.meta.artworkIn.width} × {rendered.meta.artworkIn.height} in inside{" "}
                  {rendered.meta.hoopIn.width} × {rendered.meta.hoopIn.height} in hoop), zero gradients.
                </Text>
              </figcaption>
            </figure>
          )}

          <Wrap gap="xs" align="center">
            <Button onClick={handleDownloadPdf} disabled={!rendered}>
              Download digitizer PDF
            </Button>
            <Button variant="outline" onClick={() => handleDownloadSvg("embroidery")} disabled={!rendered}>
              Embroidery SVG
            </Button>
            <Button variant="outline" onClick={() => handleDownloadThreads("txt")} disabled={!rendered}>
              Thread list (TXT)
            </Button>
            <Button variant="outline" onClick={() => handleDownloadThreads("json")} disabled={!rendered}>
              Thread list (JSON)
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

        <VStack gap="md" className="min-w-0">
          <Card>
            <CardHeader>
              <CardTitle>Garment &amp; mark</CardTitle>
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
              </VStack>
            </CardContent>
          </Card>

          {rendered && (
            <Card>
              <CardHeader>
                <CardTitle>Thread list ({rendered.meta.threadChartLabel})</CardTitle>
              </CardHeader>
              <CardContent>
                <VStack gap="sm">
                  <ul className="m-0 flex list-none flex-col gap-3 p-0" data-thread-list>
                    {rendered.threads.map((t, idx) => (
                      <li key={`${t.code}-${t.sourceHex}`} className="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          className="mt-0.5 size-5 shrink-0 rounded-sm border border-border"
                          style={{ backgroundColor: t.threadHex }}
                        />
                        <VStack gap="none" className="min-w-0">
                          <Text size="callout">
                            {idx + 1}. {t.code} {t.name}
                          </Text>
                          <Text size="footnote" tone="muted" className="font-mono">
                            {t.paletteName ? `${t.paletteName} ` : ""}
                            {t.sourceHex} → {t.threadHex} (dE {t.deltaE})
                            {t.chart === "madeira" ? (t.printfulStandard ? " · Printful-15" : " · Spot") : ""}
                          </Text>
                        </VStack>
                      </li>
                    ))}
                  </ul>
                  {rendered.threads.some((t) => t.chart === "madeira" && !t.printfulStandard) && (
                    <Text size="footnote" tone="muted">
                      Spot threads sit outside Printful&apos;s 15-thread standard set: use a commercial embroiderer,
                      Coloreel Unlimited Color, or a mono colourway.
                    </Text>
                  )}
                  <Text size="footnote" tone="muted" className="border-t border-border pt-2">
                    Artwork: {rendered.meta.artworkIn.width} × {rendered.meta.artworkIn.height} in · Min stitch 0.05 in ·
                    Min gap 0.04 in
                  </Text>
                </VStack>
              </CardContent>
            </Card>
          )}
        </VStack>
      </Grid>
    </VStack>
  );
}
