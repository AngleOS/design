import type { Meta, StoryObj } from "@storybook/react-vite";
import { SquareTerminal } from "lucide-react";
import { expect, userEvent, within } from "storybook/test";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtThought,
  ChainOfThoughtTool,
} from "./chain-of-thought.js";
import { ToolCall, ToolCallContent, ToolCallHeader, ToolCallOutput } from "./tool-call.js";

const meta = {
  title: "AI/ChainOfThought",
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

function Chain({ streaming, failed = false }: { streaming: boolean; failed?: boolean }) {
  return (
    <ChainOfThought streaming={streaming} durationMs={streaming ? undefined : 6400} failed={failed}>
      <ChainOfThoughtContent>
        <ChainOfThoughtThought streaming={false} durationMs={2000}>
          They want the average of three rates. I'll compute it rather than guess.
        </ChainOfThoughtThought>
        <ChainOfThoughtTool>
          <ToolCall>
            <ToolCallHeader icon={SquareTerminal} title="Ran Python" state={failed ? "error" : "done"} />
            <ToolCallContent>
              <ToolCallOutput>{"0.0313\n"}</ToolCallOutput>
            </ToolCallContent>
          </ToolCall>
        </ChainOfThoughtTool>
        <ChainOfThoughtThought streaming={streaming} durationMs={streaming ? undefined : 1200}>
          About 3.1%. Round it for the answer.
        </ChainOfThoughtThought>
      </ChainOfThoughtContent>
    </ChainOfThought>
  );
}

export const Streaming: Story = { render: () => <Chain streaming /> };

export const Done: Story = {
  render: () => <Chain streaming={false} />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Thought for 6 seconds" }));
    const steps = within(canvas.getByRole("list", { name: "Chain of thought" })).getAllByRole("listitem");
    await expect(steps).toHaveLength(3);
    await userEvent.click(canvas.getByRole("button", { name: "Ran Python" }));
    await expect(canvas.getByText("0.0313")).toBeVisible();
  },
};

// A step that failed shows on the folded line.
export const StepFailed: Story = {
  render: () => <Chain streaming={false} failed />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: /^Thought for 6 seconds\s*, a step failed$/ })).toBeVisible();
  },
};
