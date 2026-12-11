import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { Reasoning, ReasoningContent, ReasoningTrigger } from "./reasoning.js";

const meta = {
  title: "AI/Reasoning",
  decorators: [
    (Story) => (
      <div className="w-full max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const thought =
  "They want to know whether the tomatoes need more water. July in the south, a south-facing balcony: pots dry out by midday. Daily, more in a heatwave.";

// Open while the model thinks.
export const Streaming: Story = {
  render: () => (
    <Reasoning streaming>
      <ReasoningTrigger />
      <ReasoningContent>{thought}</ReasoningContent>
    </Reasoning>
  ),
};

// Folded under how long it took, once the answer starts.
export const Done: Story = {
  render: () => (
    <Reasoning streaming={false} durationMs={4200}>
      <ReasoningTrigger />
      <ReasoningContent>{thought}</ReasoningContent>
    </Reasoning>
  ),
  play: async ({ canvas }) => {
    const trigger = canvas.getByRole("button", { name: "Thought for 4 seconds" });
    await expect(canvas.queryByText(/south-facing/)).not.toBeInTheDocument();
    await userEvent.click(trigger);
    await expect(canvas.getByText(/south-facing/)).toBeVisible();
  },
};

const longThought = Array.from({ length: 24 }, (_, i) => `Step ${i + 1}: check the next pot's soil.`).join("\n");

// A long thought scrolls in a capped box until the reader asks for all of it.
export const Long: Story = {
  render: () => (
    <Reasoning streaming={false} durationMs={95_000}>
      <ReasoningTrigger />
      <ReasoningContent>{longThought}</ReasoningContent>
    </Reasoning>
  ),
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Thought for 2 minutes" }));
    const expand = canvas.getByRole("button", { name: "Show full thinking" });
    await userEvent.click(expand);
    await expect(canvas.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
  },
};
