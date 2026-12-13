import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Separator } from "./separator.js";

const meta = {
  title: "Components/Separator",
  component: Separator,
} satisfies Meta<typeof Separator>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: () => (
    <div className="w-64 space-y-2 text-sm">
      <p className="font-medium">Design tokens</p>
      <Separator />
      <p className="text-muted-foreground">Semantic colours and typography.</p>
    </div>
  ),
};

export const Vertical: Story = {
  render: () => (
    <div className="flex h-5 items-center gap-3 text-sm">
      <span>Docs</span>
      <Separator orientation="vertical" decorative={false} />
      <span>API</span>
      <Separator orientation="vertical" decorative={false} />
      <span>Status</span>
    </div>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("separator")).toHaveLength(2);
  },
};

export const Hatch: Story = {
  render: () => (
    <div className="w-80 space-y-6">
      <div className="space-y-2">
        <h2 className="font-display text-lg tracking-wide uppercase">Heading underline</h2>
        <Separator variant="hatch" decorative={false} className="w-24" />
        <p className="text-sm text-muted-foreground">A compact 45-degree diagonal hatch rule beneath a display heading.</p>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Full-width band rule</p>
        <Separator variant="hatch" decorative={false} />
      </div>
      <div className="flex h-8 items-center gap-3 text-sm">
        <span>Left column</span>
        <Separator variant="hatch" orientation="vertical" decorative={false} />
        <span>Right column</span>
      </div>
    </div>
  ),
  play: async ({ canvas }) => {
    const rules = canvas.getAllByRole("separator");
    await expect(rules).toHaveLength(3);
    for (const rule of rules) {
      await expect(rule).toHaveAttribute("data-variant", "hatch");
    }
    const [firstRule] = rules;
    await expect(firstRule).toBeDefined();
    if (firstRule) {
      await expect(Math.round(firstRule.getBoundingClientRect().width)).toBe(96);
    }
  },
};
