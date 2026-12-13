import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { StoryMotif } from "../../.storybook/brand-slots.js";
import { Button } from "../components/button.js";
import { Heading } from "../components/heading.js";
import { VStack } from "../components/stack.js";
import { Text } from "../components/text.js";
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

// The closing block of a page: its heading is the page's own, so the band has no title and is named by it. The motif
// runs along the bottom on a phone and the band's full height from lg.
const contact = (
  <VStack gap="md" align="start" className="max-w-2xl">
    <Heading level={2} id="contact-title" className="font-display text-2xl tracking-wide uppercase sm:text-3xl">
      Ask about a dedicated region
    </Heading>
    <Text tone="muted">
      We set up a region for teams that need their traffic kept in one country. Most are ready in two weeks.
    </Text>
    <Button asChild size="lg">
      <a href="#contact">Email sales</a>
    </Button>
  </VStack>
);

export const UntitledBand: Story = {
  parameters: { layout: "fullscreen" },
  args: {
    id: "contact",
    title: undefined,
    description: undefined,
    band: true,
    tone: "muted",
    "aria-labelledby": "contact-title",
    children: contact,
  },
  play: async ({ canvas, canvasElement }) => {
    const region = canvas.getByRole("region", { name: "Ask about a dedicated region" });
    await expect(region).toHaveAttribute("id", "contact");
    await expect(canvasElement.querySelector('[data-slot="section-header"]')).toBeNull();
  },
};

export const UntitledBandDark: Story = {
  ...UntitledBand,
  globals: { scheme: "dark" },
  play: undefined,
};

export const MotifBand: Story = {
  ...UntitledBand,
  args: { ...UntitledBand.args, tone: "inverse", motif: <StoryMotif className="absolute right-0 bottom-0 h-full w-auto" /> },
  play: async ({ canvas, canvasElement }) => {
    const region = canvas.getByRole("region", { name: "Ask about a dedicated region" });
    const layer = canvasElement.querySelector('[data-slot="section-motif"]');
    await expect(layer).toHaveAttribute("aria-hidden", "true");
    await expect(getComputedStyle(layer as Element).zIndex).toBe("-10");
    await expect(region).toContainElement(layer as HTMLElement);
  },
};

export const MotifBandDark: Story = {
  ...MotifBand,
  globals: { scheme: "dark" },
  play: undefined,
};

export const MotifBandPhone: Story = {
  ...MotifBand,
  globals: { viewport: { value: "phone", isRotated: false } },
  play: undefined,
};

export const GridAndHatchBand: Story = {
  parameters: { layout: "fullscreen" },
  args: {
    id: "architecture",
    title: "Formal architecture",
    description: "An architectural coordinate grid behind an inverse band with a 45-degree hatch heading underline.",
    band: true,
    tone: "inverse",
    display: true,
    pattern: "grid",
    rule: "hatch",
    children: regions,
  },
  play: async ({ canvas, canvasElement }) => {
    const region = canvas.getByRole("region", { name: "Formal architecture" });
    await expect(region).toHaveAttribute("data-pattern", "grid");
    await expect(getComputedStyle(region).backgroundColor).not.toBe(getComputedStyle(document.body).backgroundColor);
    const rule = canvasElement.querySelector('[data-slot="section-rule"]');
    await expect(rule).toHaveAttribute("data-variant", "hatch");
    await expect(Math.round((rule as HTMLElement).getBoundingClientRect().width)).toBe(96);
  },
};
