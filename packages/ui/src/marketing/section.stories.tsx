import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Section } from "./section.js";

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
