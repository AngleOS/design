import type { Meta, StoryObj } from "@storybook/react-vite";
import { Textarea } from "./textarea.js";

const meta = {
  title: "Components/Textarea",
  component: Textarea,
  args: { "aria-label": "Notes", placeholder: "Write a short summary..." },
} satisfies Meta<typeof Textarea>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <div className="w-80">
      <Textarea {...args} />
    </div>
  ),
};

export const States: Story = {
  render: () => (
    <div className="flex w-80 flex-col gap-3">
      <Textarea aria-label="Valid notes" defaultValue="Ready to ship." />
      <Textarea aria-label="Invalid notes" aria-invalid="true" defaultValue="Too short" />
      <Textarea aria-label="Disabled notes" disabled defaultValue="Read-only" />
    </div>
  ),
};
