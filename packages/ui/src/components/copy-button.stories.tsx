import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, spyOn, userEvent, waitFor } from "storybook/test";
import { CopyButton, CopyButtonView } from "./copy-button.js";

const meta = {
  title: "Components/CopyButton",
  component: CopyButton,
  tags: ["!stable", "experimental"],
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

export const Icon: Story = {
  play: async ({ args, canvas }) => {
    const button = canvas.getByRole("button", { name: "Copy command" });
    await userEvent.click(button);
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith("npm install @angleos/ui");
    await expect(args.onCopied).toHaveBeenCalledOnce();
    // The icon button keeps its name; a status says "Copied" beside it.
    await expect(button).toHaveAccessibleName("Copy command");
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("Copied"));
  },
};

export const Labelled: Story = {
  args: { variant: "labelled", label: "Copy link", text: () => "https://example.test/invite" },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Copy link" }));
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith("https://example.test/invite");
    await expect(await canvas.findByRole("button", { name: "Copied" })).toBeVisible();
    await waitFor(() => expect(canvas.getByRole("button", { name: "Copy link" })).toBeVisible(), {
      timeout: 3000,
    });
  },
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
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("button", { name: "Copy" })).toHaveLength(2);
    await expect(canvas.getByRole("button", { name: "Copy link" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Copied" })).toBeVisible();
  },
};
