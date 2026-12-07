import type { Meta, StoryObj } from "@storybook/react-vite";
import { Boxes, LockKeyhole, ShieldCheck, Zap } from "lucide-react";
import { expect } from "storybook/test";
import { FeatureGrid } from "./feature-grid.js";

const pillars = [
  {
    icon: <Zap />,
    title: "Ready immediately",
    description: "Sub-second cold starts with no cluster provisioning or idle capacity to babysit.",
  },
  {
    icon: <ShieldCheck />,
    title: "Full control",
    description: "Choose regions, retention policies, and routing rules per workspace.",
  },
  {
    icon: <Boxes />,
    title: "Open ecosystem",
    description: "Bring standard libraries and existing clients without rewriting your stack.",
  },
  {
    icon: <LockKeyhole />,
    title: "Private by design",
    description: "Zero request logging, encrypted storage, and verifiable builds.",
  },
];

const steps = [
  {
    eyebrow: "Step 1",
    title: "Create a workspace",
    description: "Sign in and generate an API key in under thirty seconds.",
    link: { label: "Quickstart guide", href: "#quickstart" },
  },
  {
    eyebrow: "Step 2",
    title: "Point your client",
    description: "Swap one base URL in your existing SDK configuration.",
    link: { label: "SDK examples", href: "#sdks" },
  },
  {
    eyebrow: "Step 3",
    title: "Ship to production",
    description: "Monitor latency, set spend limits, and scale without migrations.",
    link: { label: "Production checklist", href: "#prod" },
  },
];

const meta = {
  title: "Marketing/FeatureGrid",
  component: FeatureGrid,
  parameters: { layout: "padded" },
  args: { items: pillars, headingAs: "h2" },
} satisfies Meta<typeof FeatureGrid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PlainPillars: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { name: "Ready immediately" })).toBeVisible();
    await expect(canvas.getAllByRole("listitem")).toHaveLength(4);
  },
};

export const OrderedCards: Story = {
  args: {
    items: steps,
    variant: "cards",
    columns: 3,
    ordered: true,
    headingAs: "h2",
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("list").tagName).toBe("OL");
    await expect(canvas.getByRole("link", { name: "Quickstart guide" })).toBeVisible();
  },
};
