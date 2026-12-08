import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, spyOn } from "storybook/test";
import { CopyButton, CopyButtonView } from "./copy-button.js";

const meta = {
  title: "Components/CopyButton",
  component: CopyButton,
  args: {
    text: "npm install @angleos/ui",
    label: "Copy command",
    onCopied: fn(),
  },
  beforeEach: () => {
    spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  },
} satisfies Meta<typeof CopyButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Icon: Story = {};

export const Labelled: Story = {
  args: { variant: "labelled", label: "Copy link", text: () => "https://example.test/invite" },
};

export const States: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <CopyButtonView copied={false} label="Copy" />
      <CopyButtonView copied label="Copy" />
      <CopyButtonView copied={false} variant="labelled" label="Copy link" />
      <CopyButtonView copied variant="labelled" label="Copy link" />
    </div>
  ),
};
