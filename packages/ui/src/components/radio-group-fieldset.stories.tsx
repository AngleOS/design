import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent } from "storybook/test";
import { RadioGroupFieldSet, type RadioGroupOption } from "./radio-group-fieldset.js";

const categoryOptions: readonly RadioGroupOption<"bug" | "billing" | "feature">[] = [
  { value: "bug", label: "Something broke" },
  { value: "billing", label: "Billing question" },
  { value: "feature", label: "Feature request" },
];

const gpuOptions: readonly RadioGroupOption<"ask" | "fast" | "balanced" | "archive">[] = [
  {
    value: "ask",
    label: "Ask each time",
    description: "Shows available hardware with prices before starting.",
  },
  {
    value: "fast",
    label: "Fast tier",
    description: "Lowest latency for interactive sessions.",
  },
  {
    value: "balanced",
    label: "Balanced tier",
    description: "Lower hourly cost for longer batch runs.",
  },
  {
    value: "archive",
    label: "Legacy cluster",
    description: "Unavailable in this region.",
    disabled: true,
  },
];

const meta = {
  title: "Components/RadioGroupFieldSet",
  component: RadioGroupFieldSet,
} satisfies Meta<typeof RadioGroupFieldSet>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    legend: "What is it about?",
    options: categoryOptions,
    defaultValue: "bug",
    className: "w-full max-w-md",
  },
  play: async ({ canvas }) => {
    const group = canvas.getByRole("radiogroup", { name: "What is it about?" });
    await expect(group).toBeInTheDocument();
    const bug = canvas.getByRole("radio", { name: "Something broke" });
    await expect(bug).toBeChecked();

    const billing = canvas.getByRole("radio", { name: "Billing question" });
    await userEvent.click(billing);
    await expect(billing).toBeChecked();
    await expect(bug).not.toBeChecked();
  },
};

export const WithDescriptions: Story = {
  args: {
    legend: "Compute tier",
    legendVariant: "legend",
    description: "Default hardware used when starting an open-weight model.",
    options: gpuOptions,
    defaultValue: "ask",
    className: "w-full max-w-md",
  },
  play: async ({ canvas }) => {
    const fast = canvas.getByRole("radio", { name: "Fast tier" });
    await expect(fast).toHaveAccessibleDescription("Lowest latency for interactive sessions.");
    await userEvent.click(fast);
    await expect(fast).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Legacy cluster" })).toBeDisabled();
  },
};

export const Cards: Story = {
  args: {
    legend: "Compute tier",
    legendVariant: "legend",
    description: "Select a default tier for new sessions.",
    layout: "card",
    options: gpuOptions,
    defaultValue: "balanced",
    className: "w-full max-w-md",
  },
  play: async ({ canvas }) => {
    const balanced = canvas.getByRole("radio", { name: "Balanced tier" });
    await expect(balanced).toBeChecked();

    await userEvent.click(canvas.getByText("Lowest latency for interactive sessions."));
    const fast = canvas.getByRole("radio", { name: "Fast tier" });
    await expect(fast).toBeChecked();
    await expect(balanced).not.toBeChecked();
    await expect(canvas.getByRole("radio", { name: "Legacy cluster" })).toBeDisabled();
  },
};

export const ErrorState: Story = {
  args: {
    legend: "What is it about?",
    description: "Your report goes to the operations team.",
    layout: "card",
    options: categoryOptions,
    value: "",
    error: "Pick what it's about.",
    className: "w-full max-w-md",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("alert")).toHaveTextContent("Pick what it's about.");
    const group = canvas.getByRole("radiogroup", { name: "What is it about?" });
    await expect(group).toHaveAttribute("aria-invalid", "true");
    await expect(group).toHaveAccessibleDescription(
      "Your report goes to the operations team. Pick what it's about.",
    );
  },
};

export const Disabled: Story = {
  args: {
    legend: "Compute tier",
    description: "Managed by your workspace administrator.",
    layout: "card",
    options: gpuOptions.slice(0, 3),
    defaultValue: "fast",
    disabled: true,
    className: "w-full max-w-md",
  },
  play: async ({ canvas }) => {
    const fast = canvas.getByRole("radio", { name: "Fast tier" });
    await expect(fast).toBeDisabled();
    await expect(fast).toBeChecked();
  },
};
