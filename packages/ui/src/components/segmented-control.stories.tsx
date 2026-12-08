import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SegmentedControl } from "./segmented-control.js";

const segments = [
  { value: "all", label: "All" },
  { value: "running", label: "Running" },
  { value: "failed", label: "Failed" },
  { value: "archived", label: "Archived", disabled: true },
] as const;

const meta = {
  title: "Components/SegmentedControl",
  component: SegmentedControl,
  args: {
    label: "Filter",
    value: "all",
    onValueChange: () => {},
    segments,
  },
} satisfies Meta<typeof SegmentedControl>;
export default meta;
type Story = StoryObj<typeof meta>;

function Controlled() {
  const [value, setValue] = useState<(typeof segments)[number]["value"]>("all");
  return (
    <SegmentedControl
      label="Filter runs"
      value={value}
      onValueChange={setValue}
      segments={segments}
    />
  );
}

export const Default: Story = {
  render: () => <Controlled />,
};
