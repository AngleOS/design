import type { Meta, StoryObj } from "@storybook/react-vite";
import { Globe, SquareTerminal } from "lucide-react";
import { expect, userEvent } from "storybook/test";
import { ToolCall, ToolCallContent, ToolCallHeader, ToolCallInput, ToolCallOutput } from "./tool-call.js";

const meta = {
  title: "AI/ToolCall",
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

export const Done: Story = {
  render: () => (
    <ToolCall>
      <ToolCallHeader icon={SquareTerminal} title="Ran Python" state="done" detail="0.4 s" />
      <ToolCallContent>
        <ToolCallInput title="Python" language="python">
          {"rates = [0.031, 0.029, 0.034]\nprint(sum(rates) / len(rates))"}
        </ToolCallInput>
        <ToolCallOutput>{"0.03133333333333333\n"}</ToolCallOutput>
      </ToolCallContent>
    </ToolCall>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.queryByText("Output")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: /^Ran Python/ }));
    await expect(canvas.getByText("Output")).toBeVisible();
    await expect(canvas.getByText("0.03133333333333333")).toBeVisible();
  },
};

export const Running: Story = {
  render: () => (
    <ToolCall>
      <ToolCallHeader icon={Globe} title="Searching the web for heat pump efficiency below freezing" state="running" />
    </ToolCall>
  ),
};

// A failed call says so on its line, to screen readers too, and opens to what went wrong.
export const Failed: Story = {
  render: () => (
    <ToolCall defaultOpen>
      <ToolCallHeader icon={Globe} title="Read energy.example/report" state="error" />
      <ToolCallContent>
        <ToolCallOutput title="Error">The page took longer than 30 seconds to answer.</ToolCallOutput>
      </ToolCallContent>
    </ToolCall>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: /^Read energy\.example\/report\s*, failed$/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  },
};

// When the title already says it failed, stateLabel={null} drops ", failed" so screen readers hear it once.
export const FailedOwnTitle: Story = {
  render: () => (
    <ToolCall defaultOpen>
      <ToolCallHeader icon={SquareTerminal} title="Python failed" state="error" stateLabel={null} />
      <ToolCallContent>
        <ToolCallOutput title="Error">NameError: name 'rates' is not defined</ToolCallOutput>
      </ToolCallContent>
    </ToolCall>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Python failed" })).toHaveAttribute("aria-expanded", "true");
  },
};
