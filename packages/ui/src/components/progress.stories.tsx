import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Progress } from "./progress.js";

const meta = {
  title: "Components/Progress",
  component: Progress,
  args: { value: 60, "aria-label": "Upload progress" },
} satisfies Meta<typeof Progress>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="w-72">
      <Progress {...args} />
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("progressbar", { name: "Upload progress" })).toHaveAttribute(
      "aria-valuenow",
      "60",
    );
  },
};

export const States: Story = {
  render: () => (
    <div className="flex w-72 flex-col gap-3">
      <Progress value={0} aria-label="Not started" />
      <Progress value={45} aria-label="Halfway" />
      <Progress value={100} aria-label="Complete" />
    </div>
  ),
};
