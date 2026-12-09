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
    title: "Open models, served from Frankfurt and Dallas.",
    description:
      "Send OpenAI-format requests to Llama 3.3 70B or Qwen 3 32B. Each API key stays in the region you pick, and prompts are never written to disk.",
    motif: <StoryMotif />,
    actions: (
      <>
        <Button asChild size="lg">
          <a href="#keys">
            Create an API key <ArrowRight data-icon="inline-end" />
          </a>
        </Button>
        <Button asChild variant="outline" size="lg">
          <a href="#reference">Read the API reference</a>
        </Button>
      </>
    ),
    note: "$5 of usage on sign-up, then $0.60 per million input tokens.",
  },
} satisfies Meta<typeof Hero>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Open models, served from Frankfurt and Dallas.",
    );
    await expect(canvas.getByRole("link", { name: /Create an API key/ })).toBeVisible();
  },
};

export const CenteredEditorial: Story = {
  args: {
    display: false,
    align: "center",
    motif: undefined,
    title: "Prices per million tokens",
    description: "Every plan pays the same rates. Plans differ in rate limits, regions and support hours.",
    note: undefined,
  },
};

// A home page's first screen: the headline a size up at each breakpoint.
export const Large: Story = {
  args: { size: "lg" },
};

export const LargePhone: Story = {
  args: { size: "lg" },
  globals: { viewport: { value: "phone", isRotated: false } },
  play: async ({ canvas, canvasElement }) => {
    // The headline wraps inside the phone's width rather than pushing the page sideways.
    const title = canvas.getByRole("heading", { level: 1 });
    await expect(title.scrollWidth).toBeLessThanOrEqual(canvasElement.getBoundingClientRect().width);
  },
};
