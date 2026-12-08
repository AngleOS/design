import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor } from "storybook/test";
import { CodeBlock } from "./code-block.js";

const meta = {
  title: "Components/CodeBlock",
  component: CodeBlock,
  tags: ["!stable", "experimental"],
  args: {
    language: "ts",
    code: `import { Button } from "@angleos/ui";

export function Save({ onSave }: { onSave: () => void }) {
  return <Button onClick={onSave}>Save</Button>;
}
`,
  },
  decorators: [(Story) => <div className="max-w-xl">{Story()}</div>],
} satisfies Meta<typeof CodeBlock>;
export default meta;
type Story = StoryObj<typeof meta>;

// The highlighter loads on first use, so the play waits for the first coloured token.
const coloured = (el: HTMLElement) => el.querySelector("code span[style*='color']");

export const Highlighted: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText("ts")).toBeVisible();
    await waitFor(() => expect(coloured(canvasElement)).not.toBeNull(), { timeout: 10_000 });
    await expect(canvas.getByRole("button", { name: /copy/i })).toBeVisible();
  },
};

export const Diff: Story = {
  args: {
    title: "button.tsx",
    code: `const size = "sm";
const size = "lg";
export { size };
`,
    signs: ["-", "+"],
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText("button.tsx")).toBeVisible();
    await waitFor(() => expect(coloured(canvasElement)).not.toBeNull(), { timeout: 10_000 });
  },
};

export const Folded: Story = {
  args: {
    language: "",
    title: "Output",
    fold: true,
    code: Array.from({ length: 40 }, (_, i) => `line ${i + 1}`).join("\n"),
  },
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: /Show all 40 lines/ }));
    await expect(canvas.getByText(/line 40/)).toBeVisible();
  },
};
