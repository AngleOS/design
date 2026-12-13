// Print & Merch / Hats: front-panel embroidery studio calling @angleos/print directly.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import { EmbroideryStudio, type EmbroideryStoryArgs } from "./embroidery-studio.js";

const meta = {
  title: "Print & Merch/Hats",
  component: EmbroideryStudio,
  parameters: { layout: "padded" },
  args: {
    product: "hat",
    brand: "toolbar",
    colourway: "",
    lockup: "horizontal",
    threadChart: "madeira",
    view: "mockup",
  },
  argTypes: {
    product: { table: { disable: true } },
    brand: { control: "inline-radio", options: ["toolbar", "angle", "angle-games", "saltmarsh"] },
    lockup: { control: "inline-radio", options: ["horizontal", "vertical", "icon"] },
    threadChart: { control: "inline-radio", options: ["madeira", "isacord"] },
    view: { control: "inline-radio", options: ["mockup", "artwork"] },
    suppressBrowserDownload: { table: { disable: true } },
    onDownload: { table: { disable: true } },
  },
} satisfies Meta<typeof EmbroideryStudio>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  name: "Angle (Night)",
  play: async ({ canvasElement }) => {
    await waitFor(
      () => {
        const img = canvasElement.querySelector<HTMLImageElement>('img[data-print-preview="hat-mockup"]');
        expect(img).toBeTruthy();
        expect(img!.src).toMatch(/^data:image\/svg\+xml/);
        expect(canvasElement.querySelector("[data-thread-list]")).toBeTruthy();
      },
      { timeout: 10_000 },
    );
  },
};

export const AngleCastleton: Story = {
  name: "Angle (Castleton)",
  args: { brand: "toolbar", colourway: "castleton", view: "mockup" },
};

export const Saltmarsh: Story = {
  name: "Saltmarsh (client)",
  globals: { theme: "demo" },
  args: { brand: "toolbar", colourway: "dark", view: "mockup" },
};

export const AngleGames: Story = {
  name: "Angle Games",
  globals: { theme: "angle-games" },
  args: { brand: "toolbar", colourway: "dusk", view: "mockup" },
};

export const InteractiveWorkflow: Story = {
  tags: ["!dev"],
  args: { suppressBrowserDownload: true, onDownload: fn() } satisfies Partial<EmbroideryStoryArgs>,
  play: async ({ canvas, canvasElement, args }) => {
    await waitFor(
      () => {
        expect(canvasElement.querySelector('img[data-print-preview="hat-mockup"]')).toBeTruthy();
      },
      { timeout: 10_000 },
    );

    // Switch preview to flat Embroidery file and verify zero-gradient SVG renders.
    await userEvent.click(canvas.getByRole("radio", { name: "Embroidery file" }));
    await waitFor(() => {
      expect(canvasElement.querySelector('img[data-print-preview="hat-artwork"]')).toBeTruthy();
    });

    // Download flat embroidery SVG and thread list.
    await userEvent.click(canvas.getByRole("button", { name: "Embroidery SVG" }));
    await userEvent.click(canvas.getByRole("button", { name: "Thread list (JSON)" }));
    const spy = args.onDownload as ReturnType<typeof fn>;
    expect(spy).toHaveBeenCalledTimes(2);
    const svgOut = spy.mock.calls[0]?.[0] as { filename: string; bytes: Uint8Array };
    const svgText = new TextDecoder().decode(svgOut.bytes);
    expect(svgOut.filename).toMatch(/^angle-hat-front-panel-.*-embroidery\.svg$/);
    expect(svgText).not.toMatch(/linearGradient|radialGradient/i);
    expect(svgText).not.toMatch(/<text\b/i);

    const jsonOut = spy.mock.calls[1]?.[0] as { filename: string; bytes: Uint8Array };
    const threadData = JSON.parse(new TextDecoder().decode(jsonOut.bytes));
    expect(threadData.threads.length).toBeGreaterThanOrEqual(1);
    expect(threadData.threads.length).toBeLessThanOrEqual(3);
  },
};
