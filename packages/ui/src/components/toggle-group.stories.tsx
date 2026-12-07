import type { Meta, StoryObj } from "@storybook/react-vite";
import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import { expect, userEvent } from "storybook/test";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group.js";

const meta = {
  title: "Components/ToggleGroup",
  component: ToggleGroup,
  args: { type: "single" },
} satisfies Meta<typeof ToggleGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const AttachedOutline: Story = {
  render: () => (
    <ToggleGroup type="single" variant="outline" spacing={0} defaultValue="left" aria-label="Align">
      <ToggleGroupItem value="left" aria-label="Align left">
        <AlignLeft aria-hidden />
      </ToggleGroupItem>
      <ToggleGroupItem value="center" aria-label="Align center">
        <AlignCenter aria-hidden />
      </ToggleGroupItem>
      <ToggleGroupItem value="right" aria-label="Align right">
        <AlignRight aria-hidden />
      </ToggleGroupItem>
    </ToggleGroup>
  ),
  play: async ({ canvas }) => {
    const center = canvas.getByRole("radio", { name: "Align center" });
    await userEvent.click(center);
    await expect(center).toBeChecked();
  },
};

export const SpacedMultiple: Story = {
  render: () => (
    <ToggleGroup type="multiple" variant="outline" spacing={2} defaultValue={["a"]}>
      <ToggleGroupItem value="a">Alpha</ToggleGroupItem>
      <ToggleGroupItem value="b">Beta</ToggleGroupItem>
      <ToggleGroupItem value="c">Gamma</ToggleGroupItem>
    </ToggleGroup>
  ),
};
