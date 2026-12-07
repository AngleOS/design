import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowRight } from "lucide-react";
import { expect } from "storybook/test";
import { StoryMotif } from "../../.storybook/brand-slots.js";
import { Button } from "../components/button.js";
import { Hero } from "./hero.js";

const meta = {
  title: "Marketing/Hero",
  component: Hero,
  parameters: { layout: "padded" },
  args: {
    eyebrow: "Now in public beta",
    title: "Private infrastructure, ready now.",
    description: "Run your own workloads with predictable latency, clear pricing, and zero surprise lock-in.",
    motif: <StoryMotif />,
    actions: (
      <>
        <Button asChild size="lg">
          <a href="#start">
            Get started <ArrowRight data-icon="inline-end" />
          </a>
        </Button>
        <Button asChild variant="outline" size="lg">
          <a href="#docs">Read the docs</a>
        </Button>
      </>
    ),
    note: "No credit card required · cancel anytime",
  },
} satisfies Meta<typeof Hero>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("Private infrastructure, ready now.");
    await expect(canvas.getByRole("link", { name: /Get started/ })).toBeVisible();
  },
};

export const CenteredEditorial: Story = {
  args: {
    display: false,
    align: "center",
    eyebrow: undefined,
    motif: undefined,
    title: "Simple pricing for teams of any size",
    description: "Start free, upgrade when you need dedicated capacity.",
    note: undefined,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent("Simple pricing for teams of any size");
  },
};
