import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check } from "lucide-react";
import { expect } from "storybook/test";
import { Badge } from "./badge.js";

const meta = {
  title: "Components/Badge",
  component: Badge,
  args: { children: "Badge" },
  argTypes: {
    variant: {
      control: "select",
      options: ["default", "secondary", "destructive", "outline", "ghost", "link"],
    },
  },
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Badge")).toHaveAttribute("data-slot", "badge");
  },
};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      {(["default", "secondary", "destructive", "outline", "ghost", "link"] as const).map(
        (variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ),
      )}
    </div>
  ),
};

export const WithIcon: Story = {
  args: {
    variant: "secondary",
    children: (
      <>
        <Check aria-hidden /> Verified
      </>
    ),
  },
};

export const AsLink: Story = {
  args: {
    asChild: true,
    variant: "outline",
    children: <a href="#release">v2.0</a>,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("link", { name: "v2.0" })).toHaveAttribute("data-slot", "badge");
  },
};
