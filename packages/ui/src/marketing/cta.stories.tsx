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
    title: "Make your first request in five minutes",
    description: "Create a key, set the base URL to api.example.com/v1 and keep the OpenAI client you already use.",
    motif: <StoryMotif />,
    actions: (
      <>
        <Button asChild size="lg">
          <a href="#keys">Create an API key</a>
        </Button>
        <Button asChild variant="outline" size="lg">
          <a href="#pricing">See token prices</a>
        </Button>
      </>
    ),
    note: "$5 of usage on sign-up. No card until you go past it.",
  },
} satisfies Meta<typeof Cta>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Card: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Make your first request in five minutes" })).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Create an API key" })).toBeVisible();
  },
};

export const BandCentered: Story = {
  parameters: { layout: "fullscreen" },
  args: {
    variant: "band",
    align: "center",
    motif: undefined,
  },
};

export const Inline: Story = {
  args: {
    variant: "inline",
    motif: undefined,
  },
};
