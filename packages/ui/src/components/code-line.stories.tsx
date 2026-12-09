import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { CodeLine } from "./code-line.js";

const meta = {
  title: "Components/CodeLine",
  component: CodeLine,
  args: { code: "npm i @acme/ui", label: "Copy command" },
  decorators: [(Story) => <div className="max-w-md">{Story()}</div>],
} satisfies Meta<typeof CodeLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("npm i @acme/ui")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Copy command" })).toHaveAttribute("type", "button");
  },
};

// A line wider than its box scrolls inside it.
export const LongLine: Story = {
  args: { code: "curl -X POST https://eu.api.example.com/v1/chat/completions -H 'Authorization: Bearer $KEY'" },
  decorators: [(Story) => <div className="max-w-xs">{Story()}</div>],
};
