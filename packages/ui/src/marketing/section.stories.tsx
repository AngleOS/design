import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Section } from "./section.js";

const meta = {
  title: "Marketing/Section",
  component: Section,
  parameters: { layout: "padded" },
  args: {
    id: "how-it-works",
    title: "How it works",
    description: "Start in minutes with sensible defaults and zero lock-in.",
    children: (
      <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        Section content lives here.
      </div>
    ),
  },
} satisfies Meta<typeof Section>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    const region = canvas.getByRole("region", { name: "How it works" });
    await expect(region).toHaveAttribute("id", "how-it-works");
  },
};

export const CenteredWithEyebrow: Story = {
  args: {
    id: "architecture",
    eyebrow: "Architecture",
    title: "Built to scale quietly",
    align: "center",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Built to scale quietly" })).toBeVisible();
  },
};
