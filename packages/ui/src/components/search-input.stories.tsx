import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect } from "storybook/test";
import { SearchInput } from "./search-input.js";

const meta = {
  title: "Components/SearchInput",
  component: SearchInput,
  args: {
    label: "Search items",
    value: "",
    onValueChange: () => {},
  },
} satisfies Meta<typeof SearchInput>;
export default meta;
type Story = StoryObj<typeof meta>;

function Controlled({ initial = "", pending = false }: { initial?: string; pending?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="w-72">
      <SearchInput label="Search items" value={value} onValueChange={setValue} pending={pending} />
    </div>
  );
}

export const Default: Story = {
  render: () => <Controlled />,
};

export const Pending: Story = {
  render: () => <Controlled initial="design" pending />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status", { name: "Searching" })).toBeVisible();
  },
};
