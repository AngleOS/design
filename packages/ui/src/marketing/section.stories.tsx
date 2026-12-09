import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Section } from "./section.js";
import { Steps } from "./steps.js";

const meta = {
  title: "Marketing/Section",
  component: Section,
  parameters: { layout: "padded" },
  args: {
    id: "how-it-works",
    title: "How a request is handled",
    description: "A request takes about 40 ms to reach a worker in your key's region before the model starts.",
    children: (
      <p className="max-w-2xl text-foreground">
        The worker holds your prompt in memory, streams the response back over the same connection and clears its
        buffers when the stream closes. Logs keep the token counts and the status code, never the text.
      </p>
    ),
  },
} satisfies Meta<typeof Section>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    const region = canvas.getByRole("region", { name: "How a request is handled" });
    await expect(region).toHaveAttribute("id", "how-it-works");
  },
};

export const Centered: Story = {
  args: {
    id: "regions",
    title: "Two regions, one API",
    description: "Frankfurt (eu-central) and Dallas (us-south). Each API key is bound to one of them.",
    align: "center",
    children: undefined,
  },
};

const regions = (
  <Steps
    items={[
      { title: "Pick a region", description: "Frankfurt or Dallas, per API key." },
      { title: "Send requests there", description: "Prompts stay in memory in that region." },
      { title: "Read the logs", description: "Token counts and status codes, kept for 30 days." },
    ]}
  />
);

// A full-bleed band in the theme's dark scheme, on a light page: the ground runs edge to edge, the content keeps to
// the page's column and gutters.
export const InverseBand: Story = {
  parameters: { layout: "fullscreen" },
  args: {
    id: "data",
    title: "Where your data goes",
    description: "Each API key is bound to one region, and requests made with it never leave that region.",
    band: true,
    tone: "inverse",
    display: true,
    children: regions,
  },
  play: async ({ canvas, canvasElement }) => {
    const region = canvas.getByRole("region", { name: "Where your data goes" });
    await expect(region.getBoundingClientRect().width).toBe(canvasElement.getBoundingClientRect().width);
    await expect(getComputedStyle(region).backgroundColor).not.toBe(getComputedStyle(document.body).backgroundColor);
  },
};

export const InverseBandPhone: Story = {
  ...InverseBand,
  globals: { viewport: { value: "phone", isRotated: false } },
  play: undefined,
};

export const InverseBandLaptop: Story = {
  ...InverseBand,
  globals: { viewport: { value: "laptop", isRotated: false } },
  play: undefined,
};

export const MutedBandTablet: Story = {
  parameters: { layout: "fullscreen" },
  globals: { viewport: { value: "tablet", isRotated: false } },
  args: { ...InverseBand.args, id: "data-muted", tone: "muted", display: false },
};
