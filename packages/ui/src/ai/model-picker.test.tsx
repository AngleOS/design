import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ModelPicker, type PickerModel } from "./model-picker.js";

const models: PickerModel[] = [
  { id: "fast", name: "Fast", description: "Quick answers", group: "Everyday" },
  { id: "deep", name: "Deep", description: "Thinks first", group: "Everyday" },
  { id: "local", name: "Local", group: "On this device", keywords: ["offline"] },
];

describe("ModelPicker", () => {
  it("names the model chosen, and picks another from its list", async () => {
    const onValueChange = vi.fn();
    render(<ModelPicker models={models} value="fast" onValueChange={onValueChange} />);

    await userEvent.click(screen.getByRole("button", { name: "Fast" }));
    expect(screen.getByRole("group", { name: "On this device" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Fast/ })).toHaveAttribute("data-checked", "true");

    await userEvent.click(screen.getByRole("option", { name: /Local/ }));
    expect(onValueChange).toHaveBeenCalledWith("local");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("searches a long list by name, group and keywords", async () => {
    const many = [
      ...models,
      ...Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, name: `Model ${i}` })),
    ];
    render(<ModelPicker models={many} value="" onValueChange={vi.fn()} />);

    await userEvent.click(screen.getByRole("button", { name: "Choose a model" }));
    await userEvent.type(screen.getByPlaceholderText("Search models"), "offline");

    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option")).toHaveTextContent("Local");
  });
});
