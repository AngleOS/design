import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { type Paste, PastedTextChips } from "./pasted-text.js";

const meta = {
  title: "AI/PastedTextChips",
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const report = Array.from({ length: 42 }, (_, i) => `Row ${i + 1}: 1,204 sessions`).join("\n");

// AIComposer's long pastes: each opens to be edited, or put back into the message as text.
export const Default: Story = {
  render: () => {
    const [pastes, setPastes] = useState<Paste[]>([
      { key: 0, text: report },
      { key: 1, text: "x".repeat(2400) },
    ]);
    const [message, setMessage] = useState("");
    return (
      <div className="flex max-w-xl flex-col gap-2">
        <div className="flex gap-2">
          <PastedTextChips
            pastes={pastes}
            onChange={(key, text) => setPastes((now) => now.map((p) => (p.key === key ? { key, text } : p)))}
            onRemove={(key) => setPastes((now) => now.filter((p) => p.key !== key))}
            onInsert={(text) => setMessage(text.slice(0, 40))}
          />
        </div>
        <output aria-label="Message">{message}</output>
      </div>
    );
  },
  play: async ({ canvas, canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await expect(canvas.getByText("42 lines")).toBeVisible();
    await expect(canvas.getByText("2,400 characters")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Open Pasted text" }));
    await userEvent.click(await page.findByRole("button", { name: "Insert as text" }));
    await waitFor(() => expect(canvas.queryByText("42 lines")).not.toBeInTheDocument());
    await expect(canvas.getByRole("status", { name: "Message" })).toHaveTextContent("Row 1: 1,204 sessions");
  },
};
