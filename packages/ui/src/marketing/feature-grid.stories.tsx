import type { Meta, StoryObj } from "@storybook/react-vite";
import { HardDrive, MapPin } from "lucide-react";
import { expect } from "storybook/test";
import { FeatureGrid } from "./feature-grid.js";

// Icons only where they add meaning: a place and a storage rule. The other two items have none.
const facts = [
  {
    icon: <MapPin />,
    title: "Two regions",
    description: "Frankfurt and Dallas. A key created in one region is refused by the other.",
  },
  {
    icon: <HardDrive />,
    title: "Nothing on disk",
    description: "Prompts and responses live in worker memory and are cleared when the stream closes.",
  },
  {
    title: "Per-token billing",
    description: "$0.60 per million input tokens and $0.80 per million output tokens for Llama 3.3 70B.",
  },
  {
    title: "A monthly spend limit",
    description: "Each key stops with HTTP 429 once it passes its limit, $50 unless you change it.",
  },
];

const steps = [
  {
    title: "Create an API key",
    description: "Pick Frankfurt or Dallas when you create it. You can't move a key between regions later.",
    link: { label: "API keys guide", href: "#keys" },
  },
  {
    title: "Change the base URL",
    description: "Set base_url to https://api.example.com/v1 in the OpenAI SDK you already use.",
    link: { label: "SDK examples", href: "#sdks" },
  },
  {
    title: "Set a spend limit",
    description: "The default is $50 a month per key. Raise or lower it under Settings → Limits.",
    link: { label: "Limits and errors", href: "#limits" },
  },
];

const meta = {
  title: "Marketing/FeatureGrid",
  component: FeatureGrid,
  parameters: { layout: "padded" },
  args: { items: facts, headingAs: "h2" },
} satisfies Meta<typeof FeatureGrid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Two regions" })).toBeVisible();
    await expect(canvas.getAllByRole("listitem")).toHaveLength(4);
  },
};

export const OrderedSteps: Story = {
  args: {
    items: steps,
    columns: 3,
    ordered: true,
    headingAs: "h2",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list").tagName).toBe("OL");
    await expect(canvas.getByRole("heading", { name: "Create an API key" })).toHaveTextContent("1.Create an API key");
    await expect(canvas.getByRole("link", { name: "API keys guide" })).toBeVisible();
  },
};
