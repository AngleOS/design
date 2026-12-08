import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { FactList } from "./fact-list.js";

const facts = [
  { term: "Registry ID", value: "X7Q2-91KD", mono: true },
  { term: "Founded", value: "2019" },
  { term: "Primary code", value: "511210", mono: true, note: "Software publishers" },
  { term: "Headquarters", value: "Denver, Colorado" },
];

const meta = {
  title: "Marketing/FactList",
  component: FactList,
  parameters: { layout: "padded" },
  args: { items: facts },
} satisfies Meta<typeof FactList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TwoColumns: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("term")).toHaveLength(4);
    await expect(canvas.getByText("X7Q2-91KD")).toHaveClass("font-mono");
    await expect(canvas.getByText("Software publishers").tagName).toBe("DD");
  },
};

export const ThreeColumns: Story = {
  args: { columns: 3 },
};
