import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { useStoryOgPreset } from "../../.storybook/brand-slots.js";
import { OgCard } from "./og-card.js";
import { OgFramedShot } from "./og-framed-shot.js";
import { drawableTitle, OG_SIZE, svgDataUri } from "./utils.js";

function buildMockCapture(bg: string, panel: string) {
  return svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="475" viewBox="0 0 760 475"><rect width="760" height="475" fill="${bg}"/><rect x="24" y="24" width="160" height="427" rx="10" fill="${panel}"/><rect x="204" y="24" width="532" height="72" rx="10" fill="${panel}"/><rect x="204" y="116" width="532" height="335" rx="10" fill="${panel}"/></svg>`,
  );
}

function ScaledFrame({ width, height, children }: { width: number; height: number; children: React.ReactNode }) {
  const scale = 0.55;
  return (
    <div
      className="overflow-hidden rounded-xl border border-border shadow-sm"
      style={{ width: Math.round(width * scale), height: Math.round(height * scale) }}
    >
      <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left" }}>{children}</div>
    </div>
  );
}

function TitleCardPreview({ title, eyebrow }: { title: string; eyebrow?: string }) {
  const preset = useStoryOgPreset(OG_SIZE);
  return (
    <ScaledFrame width={OG_SIZE.width} height={OG_SIZE.height}>
      <OgCard {...preset} eyebrow={eyebrow} title={drawableTitle(title, "PREVIEW")} />
    </ScaledFrame>
  );
}

function StatementCardPreview({ statement }: { statement: string }) {
  const preset = useStoryOgPreset(OG_SIZE);
  return (
    <ScaledFrame width={OG_SIZE.width} height={OG_SIZE.height}>
      <OgCard {...preset} statement={statement} />
    </ScaledFrame>
  );
}

function FramedShotPreview({ kind }: { kind: "macos" | "windows" | "iphone" }) {
  const size = kind === "iphone" ? { width: 645, height: 1100 } : { width: 1200, height: 750 };
  const preset = useStoryOgPreset(size);
  const capture = kind === "iphone" ? { width: 420, height: 720 } : { width: 760, height: 475 };
  return (
    <ScaledFrame width={size.width} height={size.height}>
      <OgFramedShot
        theme={preset.theme}
        logo={preset.logo}
        backgroundArt={preset.backgroundArt}
        headline="Fast, ready now"
        captureSrc={buildMockCapture(
          preset.theme.background,
          preset.theme.frameBackground ?? preset.theme.frameBorder ?? preset.theme.foreground,
        )}
        frame={{
          size,
          kind,
          capture,
          padding: 40,
          logoHeight: 28,
          headlineSize: 40,
        }}
      />
    </ScaledFrame>
  );
}

const meta = {
  title: "OG/OgCard",
  component: TitleCardPreview,
  parameters: { layout: "padded" },
  args: {
    eyebrow: "Documentation",
    title: "Private infrastructure, ready now.",
  },
} satisfies Meta<typeof TitleCardPreview>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TitleCard: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("PRIVATE INFRASTRUCTURE, READY NOW.")).toBeVisible();
  },
};

export const StatementCard: Story = {
  render: () => (
    <StatementCardPreview statement="Every request is processed in memory and discarded once the response finishes." />
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/Every request is processed in memory/)).toBeVisible();
  },
};

export const FramedMacOS: Story = {
  render: () => <FramedShotPreview kind="macos" />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Fast, ready now")).toBeVisible();
  },
};

export const FramedWindows: Story = {
  render: () => <FramedShotPreview kind="windows" />,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Fast, ready now")).toBeVisible();
  },
};
