import type { Meta, StoryObj } from "@storybook/react-vite";
import { PenLine, Search } from "lucide-react";
import { expect, userEvent } from "storybook/test";
import { Task, TaskItem } from "./task.js";

const meta = {
  title: "AI/Task",
  decorators: [
    (Story) => (
      <div className="w-full max-w-xl text-sm">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Task icon={Search} title="Round 1: 3 searches" detail="on this device">
      <TaskItem>Searched “heat pump cold climate”: 8 results</TaskItem>
      <TaskItem>Searched “COP below −10 °C”: 5 results</TaskItem>
      <TaskItem>Search for “defrost cycle energy” failed</TaskItem>
    </Task>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list", { name: "Round 1: 3 searches" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /Round 1: 3 searches/ }));
    await expect(canvas.queryByRole("list")).not.toBeInTheDocument();
  },
};

// A step with nothing to list is a plain line.
export const PlainLine: Story = {
  render: () => <Task icon={PenLine} title="Writing the report from 13 sources" />,
};
