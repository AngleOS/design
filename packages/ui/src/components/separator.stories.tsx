import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Separator } from "./separator.js";

const meta = {
  title: "Components/Separator",
  component: Separator,
} satisfies Meta<typeof Separator>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: () => (
    <div className="w-64 space-y-2 text-sm">
      <p className="font-medium">Design tokens</p>
      <Separator />
      <p className="text-muted-foreground">Semantic colours and typography.</p>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-slot="separator"]')).toHaveAttribute(
      "data-orientation",
      "horizontal",
    );
  },
};

export const Vertical: Story = {
  render: () => (
    <div className="flex h-5 items-center gap-3 text-sm">
      <span>Docs</span>
      <Separator orientation="vertical" decorative={false} />
      <span>API</span>
      <Separator orientation="vertical" decorative={false} />
      <span>Status</span>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("separator")).toHaveLength(2);
  },
};
