import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { StoryMotif } from "../../.storybook/brand-slots.js";
import { Button } from "../components/button.js";
import { Cta } from "./cta.js";

const meta = {
  title: "Marketing/Cta",
  component: Cta,
  parameters: { layout: "padded" },
  args: {
    eyebrow: "Get started",
    title: "Ready when you are",
    description: "Spin up a workspace in seconds and move over at your own pace.",
    motif: <StoryMotif />,
    actions: (
      <>
        <Button asChild size="lg">
          <a href="#signup">Start free</a>
        </Button>
        <Button asChild variant="outline" size="lg">
          <a href="#pricing">See pricing</a>
        </Button>
      </>
    ),
    note: "Free tier included · upgrade whenever you outgrow it",
  },
} satisfies Meta<typeof Cta>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Card: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Start free" })).toBeVisible();
  },
};

export const BandCentered: Story = {
  parameters: { layout: "fullscreen" },
  args: {
    variant: "band",
    align: "center",
    motif: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "See pricing" })).toBeVisible();
  },
};

export const Inline: Story = {
  args: {
    variant: "inline",
    eyebrow: undefined,
    motif: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Ready when you are" })).toBeVisible();
  },
};
