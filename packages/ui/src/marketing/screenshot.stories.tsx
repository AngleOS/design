import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { storyMockScreenshotAt, storyMockScreenshots } from "../../.storybook/brand-slots.js";
import { Screenshot } from "./screenshot.js";

const meta = {
  title: "Marketing/Screenshot",
  component: Screenshot,
  parameters: { layout: "padded" },
  args: {
    desktop: { src: storyMockScreenshots.desktop, width: 1440, height: 900 },
    mobile: { src: storyMockScreenshots.mobile, width: 390, height: 844 },
    alt: "The console's usage page: a sidebar of API keys beside a chart of tokens per day",
    caption: "Token use for one key over 30 days, on a laptop and a phone.",
  },
} satisfies Meta<typeof Screenshot>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    const img = canvas.getByRole("img", { name: /usage page/ });
    await expect(img).toBeVisible();
    await expect(canvas.getByText("Token use for one key over 30 days, on a laptop and a phone.")).toBeVisible();
  },
};

const widths = [640, 960, 1440] as const;
const files = { 640: storyMockScreenshotAt(640), 960: storyMockScreenshotAt(960), 1440: storyMockScreenshotAt(1440) };
const variants = widths.map((width) => ({ width, src: files[width] }));
const widest = { width: 1440, src: files[1440] };

// The desktop capture at 640, 960 and 1440 px, as screenSources(…, { widths }) names them: on a 768 px tablet the
// browser loads the 960 px file (the narrowest at least 768 px wide at 1x), not the 1440 px one. The picture is
// labelled with the file it shows; resize the viewport to watch it change.
export const Responsive: Story = {
  globals: { viewport: { value: "tablet" } },
  args: {
    desktop: { src: widest.src, width: 1440, height: 900, variants },
    caption: "The usage page at three widths; the browser loads the one this screen needs.",
    priority: true,
  },
  play: async ({ canvas }) => {
    const img = canvas.getByRole<HTMLImageElement>("img", { name: /usage page/ });
    await expect(img).toHaveAttribute("sizes", "(max-width: 639px) 15rem, 100vw");
    await expect(img).toHaveAttribute("fetchpriority", "high");
    // sizes is 100vw from 640 px up, so the browser wants the viewport's width in device pixels.
    const needed = window.innerWidth * window.devicePixelRatio;
    const picked = variants.find((v) => v.width >= needed) ?? widest;
    await waitFor(() => expect(img.currentSrc).toBe(picked.src));
    if (window.innerWidth === 768 && window.devicePixelRatio === 1) await expect(picked.width).toBe(960);
  },
};
