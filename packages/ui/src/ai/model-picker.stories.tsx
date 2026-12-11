import type { Meta, StoryObj } from "@storybook/react-vite";
import { Boxes } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CommandItem } from "../components/command.js";
import { ModelPicker, type PickerModel } from "./model-picker.js";

const meta = {
  title: "AI/ModelPicker",
  component: ModelPicker,
} satisfies Meta<typeof ModelPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

const models: PickerModel[] = [
  { id: "fast", name: "Fast", description: "Quick everyday answers", group: "Everyday" },
  { id: "deep", name: "Deep", description: "Thinks before it answers", group: "Everyday" },
  { id: "code", name: "Code", description: "Reads and writes code", group: "Specialists" },
  { id: "vision", name: "Vision", description: "Reads images and PDFs", group: "Specialists" },
  { id: "translate", name: "Translate", description: "47 languages", group: "Specialists" },
  { id: "local-s", name: "Local small", description: "Runs offline", group: "On this device" },
  { id: "local-m", name: "Local medium", description: "Runs offline, needs 8 GB", group: "On this device" },
  { id: "old", name: "Legacy", description: "Retired 2026-11-30", group: "On this device", disabled: true },
];

function Picker({ list }: { list: PickerModel[] }) {
  const [model, setModel] = useState("fast");
  return (
    <ModelPicker
      models={list}
      value={model}
      onValueChange={setModel}
      footer={(close) => (
        <CommandItem value="all-models" onSelect={close}>
          <Boxes />
          More models…
        </CommandItem>
      )}
    />
  );
}

// A long list, searched by name, group or keywords.
export const Default: Story = {
  args: { models, value: "fast", onValueChange: () => {} },
  render: () => <Picker list={models} />,
  play: async ({ canvas, canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "Fast" }));
    await userEvent.type(await page.findByPlaceholderText("Search models"), "device");
    await userEvent.click(page.getByRole("option", { name: /Local small/ }));
    await expect(canvas.getByRole("button", { name: "Local small" })).toBeVisible();
  },
};

// A short list, without the search.
export const Short: Story = {
  args: { models: models.slice(0, 2), value: "fast", onValueChange: () => {} },
  render: () => <Picker list={models.slice(0, 2)} />,
  play: async ({ canvas, canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "Fast" }));
    const deep = await page.findByRole("option", { name: /Deep/ });
    await waitFor(() => expect(deep).toBeVisible());
    await expect(page.queryByPlaceholderText("Search models")).not.toBeInTheDocument();
  },
};
