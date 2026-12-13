// Print & Merch / Polos: left-chest embroidery studio calling @angleos/print directly.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, waitFor } from "storybook/test";
import { EmbroideryStudio, type EmbroideryStoryArgs } from "./embroidery-studio.js";

const meta = {
  title: "Print & Merch/Polos",
  component: EmbroideryStudio,
  parameters: { layout: "padded" },
  args: {
    product: "polo",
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
        const img = canvasElement.querySelector<HTMLImageElement>('img[data-print-preview="polo-mockup"]');
        expect(img).toBeTruthy();
        expect(img!.src).toMatch(/^data:image\/svg\+xml/);
        expect(canvasElement.querySelector("[data-thread-list]")).toBeTruthy();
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
  args: { brand: "toolbar", colourway: "light", view: "mockup" },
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
        expect(canvasElement.querySelector('img[data-print-preview="polo-mockup"]')).toBeTruthy();
      },
      { timeout: 10_000 },
    );

    // Switch thread chart to Isacord and verify thread list updates.
    await userEvent.click(canvas.getByRole("radio", { name: "Isacord" }));
    await expect(canvas.getByText(/Thread list \(Isacord 40 Polyester\)/)).toBeTruthy();

    // Switch brand to Saltmarsh and download digitizer PDF.
    await userEvent.click(canvas.getByRole("radio", { name: "Saltmarsh" }));
    await waitFor(() => {
      expect(canvas.getByRole("radio", { name: "Light" })).toBeTruthy();
    });

    await userEvent.click(canvas.getByRole("button", { name: "Download digitizer PDF" }));
    const spy = args.onDownload as ReturnType<typeof fn>;
    expect(spy).toHaveBeenCalledTimes(1);
    const pdf = spy.mock.calls[0]?.[0] as { filename: string; bytes: Uint8Array };
    expect(pdf.filename).toMatch(/^saltmarsh-polo-left-chest-.*-embroidery\.pdf$/);
    const pdfText = new TextDecoder("latin1").decode(pdf.bytes);
    expect(pdfText.startsWith("%PDF-1.4\n")).toBe(true);
    expect(pdfText).toContain("/Count 2");
    expect(pdfText).not.toContain("/Font");
  },
};
