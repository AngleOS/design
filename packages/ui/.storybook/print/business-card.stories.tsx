// Print & Merch / Business cards: live interactive business card maker calling @angleos/print directly
// (the exact same vector renderer the CLI calls), wired to Storybook's toolbar brand switcher.
import { useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import {
  CARD_SIZES,
  recommendedCardColourways,
  renderBusinessCard,
  renderCardDeskMockupSvg,
  type CardSizeId,
  type PrintColorMode,
  type RenderedBusinessCard,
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
  Field,
  FieldLabel,
  Grid,
  Heading,
  Input,
  SegmentedControl,
  Skeleton,
  Text,
  VStack,
  Wrap,
} from "../../src/index.js";
import { useStoryTheme } from "../brand-slots.js";
import {
  DEFAULT_PEOPLE,
  fontsForStoryBrand,
  loadStoryPrintFonts,
  STORY_PRINT_BRANDS,
  storyThemeToPrintBrand,
  type PrintStoryBrandId,
} from "./brands.js";

type BrandSelection = "toolbar" | PrintStoryBrandId;
type PreviewMode = "mockup" | "faces" | "proof";

interface BusinessCardStoryArgs {
  brand: BrandSelection;
  colourway: string;
  size: CardSizeId;
  colorMode: PrintColorMode;
  view: PreviewMode;
  name: string;
  title: string;
  email: string;
  phone: string;
  site: string;
  suppressBrowserDownload?: boolean;
  onDownload?: (payload: { filename: string; bytes: Uint8Array; mime: string }) => void;
}

const PREVIEW_SEGMENTS = [
  { value: "mockup", label: "Desk mockup" },
  { value: "faces", label: "Front & back" },
  { value: "proof", label: "Press proof" },
] as const;

const SIZE_SEGMENTS = [
  { value: "us", label: "US 3.5 × 2 in" },
  { value: "eu", label: "ISO 85 × 55 mm" },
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

function triggerFileDownload(filename: string, data: Uint8Array | string, mime: string) {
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

function BusinessCardStudio(args: BusinessCardStoryArgs) {
  const { theme, scheme, colourway: toolbarColourway } = useStoryTheme();

  // Brand follows Storybook's toolbar theme switcher by default, with an in-canvas switch for quick comparison.
  // Switching Storybook's toolbar clears the corresponding in-canvas override so toolbar controls stay responsive.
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

  // Derive default colourway from toolbar (for Angle: Night/Paper/Jet/Castleton/Pear/Silver; for others: dark/light).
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

  const [size, setSize] = useState<CardSizeId>(args.size);
  const [colorMode, setColorMode] = useState<PrintColorMode>(args.colorMode);
  const [view, setView] = useState<PreviewMode>(args.view);

  // Per-person form state initialized from args (or brand default when switching brands).
  const [personEdits, setPersonEdits] = useState<{
    brandId: PrintStoryBrandId;
    name: string;
    title: string;
    email: string;
    phone: string;
    site: string;
  }>({
    brandId: activeBrandId,
    name: args.name || DEFAULT_PEOPLE[activeBrandId].name,
    title: args.title || DEFAULT_PEOPLE[activeBrandId].title,
    email: args.email || DEFAULT_PEOPLE[activeBrandId].email,
    phone: args.phone || DEFAULT_PEOPLE[activeBrandId].phone,
    site: args.site || DEFAULT_PEOPLE[activeBrandId].site,
  });

  const person =
    personEdits.brandId === activeBrandId
      ? personEdits
      : {
          brandId: activeBrandId,
          ...DEFAULT_PEOPLE[activeBrandId],
        };

  const updatePerson = (field: "name" | "title" | "email" | "phone" | "site", value: string) => {
    setPersonEdits({ ...person, brandId: activeBrandId, [field]: value });
  };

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

  let rendered: RenderedBusinessCard | null = null;
  let mockupSvg = "";
  let renderError: string | null = fontError;

  if (fonts && !fontError) {
    try {
      rendered = renderBusinessCard({
        brand: activeBrand,
        person,
        colourway: activeColourway,
        size,
        colorMode,
        fonts: fontsForStoryBrand(fonts, activeBrandId),
      });
      const groundHex = activeBrand.colourways[activeColourway]?.groundHex ?? undefined;
      mockupSvg = renderCardDeskMockupSvg({
        frontSvg: rendered.frontSvg,
        backSvg: rendered.backSvg,
        size,
        ...(groundHex ? { groundHex } : {}),
        title: `${activeBrand.name} business card desk mockup`,
      });
    } catch (err) {
      renderError = err instanceof Error ? err.message : String(err);
    }
  }

  // Lead with each brand's flagship dark/light pair (Angle: Night + Paper; Angle Games: Dusk + Cream;
  // Saltmarsh: Light + Dark), while still honouring any approved colourway chosen in the Storybook toolbar.
  const primaryColourways = approvedColourways.slice(0, 2);
  const displayedColourways = primaryColourways.includes(activeColourway)
    ? primaryColourways
    : [...primaryColourways, activeColourway];
  const colourwaySegments = displayedColourways.map((key) => ({
    value: key,
    label: formatColourwayLabel(key),
  }));

  const handleDownloadPdf = () => {
    if (!rendered) return;
    const filename = `${rendered.meta.filenameBase}.pdf`;
    const bytes = args.suppressBrowserDownload
      ? rendered.pdf
      : triggerFileDownload(filename, rendered.pdf, "application/pdf");
    args.onDownload?.({ filename, bytes, mime: "application/pdf" });
    setDownloadStatus(
      `Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB, ${colorMode.toUpperCase()}, 0.125 in bleed, outlined fonts).`,
    );
  };

  const handleDownloadSvg = (kind: "front" | "back" | "mockup") => {
    if (!rendered) return;
    const svg = kind === "front" ? rendered.frontSvg : kind === "back" ? rendered.backSvg : mockupSvg;
    const filename = `${rendered.meta.filenameBase}-${kind}.svg`;
    const bytes = args.suppressBrowserDownload
      ? new TextEncoder().encode(svg)
      : triggerFileDownload(filename, svg, "image/svg+xml");
    args.onDownload?.({ filename, bytes, mime: "image/svg+xml" });
    setDownloadStatus(`Downloaded ${filename} (${(bytes.byteLength / 1000).toFixed(1)} KB).`);
  };

  const sizeSpec = CARD_SIZES[size];

  return (
    <VStack gap="lg" className="mx-auto w-full max-w-6xl">
      <VStack gap="xs">
        <Heading level={1} variant="title">
          Business cards
        </Heading>
        <Text size="body" tone="muted">
          {activeBrand.name} · {sizeSpec.label} · 0.125 in bleed · crop marks · outlined fonts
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
            <Wrap gap="xs">
              <SegmentedControl
                label="Card size"
                value={size}
                segments={SIZE_SEGMENTS}
                onValueChange={(v) => setSize(v as CardSizeId)}
              />
              <SegmentedControl
                label="Colour mode"
                value={colorMode}
                segments={COLOR_SEGMENTS}
                onValueChange={(v) => setColorMode(v as PrintColorMode)}
              />
            </Wrap>
          </Wrap>

          {renderError && (
            <Alert variant="destructive">
              <AlertTitle>Cannot render card</AlertTitle>
              <AlertDescription>{renderError}</AlertDescription>
            </Alert>
          )}

          {!fonts && !renderError && (
            <Skeleton className="aspect-[16/10] w-full rounded-lg" aria-label="Loading print fonts" />
          )}

          {rendered && view === "mockup" && (
            <figure className="overflow-hidden rounded-lg border border-border bg-card">
              <img
                src={svgDataUri(mockupSvg)}
                alt={`${activeBrand.name} business card front and back on a desk`}
                data-print-preview="mockup"
                className="block h-auto w-full"
              />
            </figure>
          )}

          {rendered && view === "faces" && (
            <Grid columns={{ base: 1, md: 2 }} gap="md">
              <figure className="flex flex-col gap-2">
                <div className="overflow-hidden border border-border bg-card">
                  <img
                    src={svgDataUri(rendered.frontSvg)}
                    alt={`${activeBrand.name} business card front for ${person.name}`}
                    data-print-preview="front"
                    className="block h-auto w-full"
                  />
                </div>
                <figcaption>
                  <Text size="footnote" tone="muted">
                    Front ({sizeSpec.widthMm} × {sizeSpec.heightMm} mm trim)
                  </Text>
                </figcaption>
              </figure>
              <figure className="flex flex-col gap-2">
                <div className="overflow-hidden border border-border bg-card">
                  <img
                    src={svgDataUri(rendered.backSvg)}
                    alt={`${activeBrand.name} business card back`}
                    data-print-preview="back"
                    className="block h-auto w-full"
                  />
                </div>
                <figcaption>
                  <Text size="footnote" tone="muted">
                    Back ({sizeSpec.widthMm} × {sizeSpec.heightMm} mm trim)
                  </Text>
                </figcaption>
              </figure>
            </Grid>
          )}

          {rendered && view === "proof" && (
            <Grid columns={{ base: 1, md: 2 }} gap="md">
              <figure className="flex flex-col gap-2">
                <div className="overflow-hidden rounded-lg border border-border bg-card p-2">
                  <img
                    src={svgDataUri(rendered.frontProofSvg)}
                    alt={`${activeBrand.name} front press proof with bleed and crop marks`}
                    data-print-preview="front-proof"
                    className="block h-auto w-full"
                  />
                </div>
                <figcaption>
                  <Text size="footnote" tone="muted">
                    Front proof (crop marks, 0.125 in bleed, blue trim, green safe area)
                  </Text>
                </figcaption>
              </figure>
              <figure className="flex flex-col gap-2">
                <div className="overflow-hidden rounded-lg border border-border bg-card p-2">
                  <img
                    src={svgDataUri(rendered.backProofSvg)}
                    alt={`${activeBrand.name} back press proof with bleed and crop marks`}
                    data-print-preview="back-proof"
                    className="block h-auto w-full"
                  />
                </div>
                <figcaption>
                  <Text size="footnote" tone="muted">
                    Back proof (crop marks, 0.125 in bleed, blue trim, green safe area)
                  </Text>
                </figcaption>
              </figure>
            </Grid>
          )}

          <Wrap gap="xs" align="center">
            <Button onClick={handleDownloadPdf} disabled={!rendered}>
              Download production PDF
            </Button>
            <Button variant="outline" onClick={() => handleDownloadSvg("front")} disabled={!rendered}>
              Front SVG
            </Button>
            <Button variant="outline" onClick={() => handleDownloadSvg("back")} disabled={!rendered}>
              Back SVG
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

        <Card>
          <CardHeader>
            <CardTitle>Brand &amp; person</CardTitle>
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
                  label="Card colourway"
                  value={activeColourway}
                  segments={colourwaySegments}
                  onValueChange={(v) => setColourwayChoice(v)}
                />
              </VStack>

              <Field>
                <FieldLabel htmlFor="print-card-name">Name</FieldLabel>
                <Input
                  id="print-card-name"
                  name="name"
                  value={person.name}
                  onChange={(e) => updatePerson("name", e.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="print-card-title">Title</FieldLabel>
                <Input
                  id="print-card-title"
                  name="title"
                  value={person.title}
                  onChange={(e) => updatePerson("title", e.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="print-card-email">Email</FieldLabel>
                <Input
                  id="print-card-email"
                  name="email"
                  preset="email"
                  value={person.email}
                  onChange={(e) => updatePerson("email", e.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="print-card-phone">Phone</FieldLabel>
                <Input
                  id="print-card-phone"
                  name="phone"
                  preset="tel"
                  value={person.phone}
                  onChange={(e) => updatePerson("phone", e.target.value)}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="print-card-site">Site</FieldLabel>
                <Input
                  id="print-card-site"
                  name="site"
                  value={person.site}
                  onChange={(e) => updatePerson("site", e.target.value)}
                />
              </Field>
            </VStack>
          </CardContent>
        </Card>
      </Grid>
    </VStack>
  );
}

const meta = {
  title: "Print & Merch/Business cards",
  component: BusinessCardStudio,
  parameters: { layout: "padded" },
  args: {
    brand: "toolbar",
    colourway: "",
    size: "us",
    colorMode: "cmyk",
    view: "mockup",
    name: DEFAULT_PEOPLE.angle.name,
    title: DEFAULT_PEOPLE.angle.title,
    email: DEFAULT_PEOPLE.angle.email,
    phone: DEFAULT_PEOPLE.angle.phone,
    site: DEFAULT_PEOPLE.angle.site,
  },
  argTypes: {
    brand: {
      control: "inline-radio",
      options: ["toolbar", "angle", "angle-games", "saltmarsh"],
    },
    size: { control: "inline-radio", options: ["us", "eu"] },
    colorMode: { control: "inline-radio", options: ["cmyk", "rgb"] },
    view: { control: "inline-radio", options: ["mockup", "faces", "proof"] },
    suppressBrowserDownload: { table: { disable: true } },
    onDownload: { table: { disable: true } },
  },
} satisfies Meta<typeof BusinessCardStudio>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: "Angle (Night)",
  play: async ({ canvasElement }) => {
    // Non-destructive check on the landing story: desk mockup renders with outlined SVG artwork.
    await waitFor(
      () => {
        const img = canvasElement.querySelector<HTMLImageElement>('img[data-print-preview="mockup"]');
        expect(img).toBeTruthy();
        expect(img!.src).toMatch(/^data:image\/svg\+xml/);
      },
      { timeout: 10_000 },
    );
  },
};

export const AnglePaper: Story = {
  name: "Angle (Paper)",
  args: { brand: "toolbar", colourway: "paper", view: "mockup" },
};

export const Saltmarsh: Story = {
  name: "Saltmarsh (client)",
  globals: { theme: "demo" },
  args: {
    brand: "toolbar",
    colourway: "light",
    view: "mockup",
    name: DEFAULT_PEOPLE.saltmarsh.name,
    title: DEFAULT_PEOPLE.saltmarsh.title,
    email: DEFAULT_PEOPLE.saltmarsh.email,
    phone: DEFAULT_PEOPLE.saltmarsh.phone,
    site: DEFAULT_PEOPLE.saltmarsh.site,
  },
};

export const AngleGames: Story = {
  name: "Angle Games",
  globals: { theme: "angle-games" },
  args: {
    brand: "toolbar",
    colourway: "dusk",
    view: "mockup",
    name: DEFAULT_PEOPLE["angle-games"].name,
    title: DEFAULT_PEOPLE["angle-games"].title,
    email: DEFAULT_PEOPLE["angle-games"].email,
    phone: DEFAULT_PEOPLE["angle-games"].phone,
    site: DEFAULT_PEOPLE["angle-games"].site,
  },
};

/** Hidden interactive workflow test (runs in Vitest Storybook project without auto-downloading on user visits). */
export const InteractiveWorkflow: Story = {
  tags: ["!dev"],
  args: { suppressBrowserDownload: true, onDownload: fn() },
  play: async ({ canvas, canvasElement, args }) => {
    await waitFor(
      () => {
        expect(canvasElement.querySelector('img[data-print-preview="mockup"]')).toBeTruthy();
      },
      { timeout: 10_000 },
    );

    // Switch to Front & back view and verify both outlined faces appear.
    await userEvent.click(canvas.getByRole("radio", { name: "Front & back" }));
    await waitFor(() => {
      expect(canvasElement.querySelector('img[data-print-preview="front"]')).toBeTruthy();
      expect(canvasElement.querySelector('img[data-print-preview="back"]')).toBeTruthy();
    });

    // Switch card size to ISO 85 × 55 mm.
    await userEvent.click(canvas.getByRole("radio", { name: "ISO 85 × 55 mm" }));
    await expect(canvas.getByText(/ISO \/ EU \(85 × 55 mm\)/)).toBeTruthy();

    // Switch brand to Saltmarsh and verify Saltmarsh colourways appear.
    await userEvent.click(canvas.getByRole("radio", { name: "Saltmarsh" }));
    await waitFor(() => {
      expect(canvas.getByRole("radio", { name: "Light" })).toBeTruthy();
      expect(canvas.getByRole("radio", { name: "Dark" })).toBeTruthy();
    });

    // Edit person name and verify PDF download produces a real outlined vector PDF.
    const nameInput = canvas.getByLabelText("Name");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Ada Lovelace");
    await userEvent.click(canvas.getByRole("button", { name: "Download production PDF" }));
    await waitFor(() => {
      expect(canvas.getByRole("status").textContent).toMatch(/Downloaded saltmarsh-ada-lovelace-.*\.pdf/);
    });
    const spy = args.onDownload as ReturnType<typeof fn>;
    expect(spy).toHaveBeenCalledTimes(1);
    const downloaded = spy.mock.calls[0]?.[0] as { filename: string; bytes: Uint8Array; mime: string };
    const pdfText = new TextDecoder("latin1").decode(downloaded.bytes);
    expect(pdfText.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdfText).toContain("/TrimBox");
    expect(pdfText).toContain("/BleedBox");
    expect(pdfText).not.toContain("/Font");
  },
};
