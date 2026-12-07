import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Callout } from "./callout.js";

const meta = {
  title: "Docs/Callout",
  component: Callout,
  parameters: { layout: "padded" },
  args: {
    variant: "note",
    title: "Heads up",
    children: "Tokens apply across every page automatically once your theme stylesheet is imported.",
  },
  argTypes: {
    variant: { control: "select", options: ["note", "tip", "warning", "danger"] },
  },
} satisfies Meta<typeof Callout>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("note")).toBeVisible();
    await expect(canvas.getByText("Heads up")).toBeVisible();
  },
};

export const AllVariants: Story = {
  render: () => (
    <div className="flex max-w-2xl flex-col gap-3">
      <Callout variant="note" title="Note">
        Requests are routed to the closest healthy region automatically.
      </Callout>
      <Callout variant="tip" title="Tip">
        Reuse a single client instance across requests to keep HTTP/2 connections warm.
      </Callout>
      <Callout variant="warning" title="Warning">
        Rotating an API key revokes the previous secret immediately.
      </Callout>
      <Callout variant="danger" title="Danger">
        Deleting a workspace permanently destroys all stored project data.
      </Callout>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("note")).toHaveLength(4);
  },
};
