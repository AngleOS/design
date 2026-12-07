import type { Meta, StoryObj } from "@storybook/react-vite";
import { BookOpen, Code2, KeyRound, Shield } from "lucide-react";
import { expect } from "storybook/test";
import { DocsCard, DocsCardGrid } from "./docs-card.js";

const meta = {
  title: "Docs/DocsCard",
  component: DocsCardGrid,
  parameters: { layout: "padded" },
} satisfies Meta<typeof DocsCardGrid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Grid: Story = {
  render: () => (
    <DocsCardGrid columns={2} className="max-w-3xl">
      <DocsCard
        icon={<BookOpen />}
        title="Quickstart"
        description="Make your first authenticated API request in five minutes."
        href="#quickstart"
      />
      <DocsCard
        icon={<KeyRound />}
        title="Authentication"
        description="Create scoped keys, rotate credentials, and enforce IP rules."
        href="#auth"
      />
      <DocsCard
        icon={<Code2 />}
        title="SDK Reference"
        description="Typed helpers for TypeScript, Python, and Go."
        href="#sdk"
      />
      <DocsCard
        icon={<Shield />}
        title="Status & SLA"
        description="Live uptime metrics and incident history."
        href="https://status.example.com"
        external
      />
    </DocsCardGrid>
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getAllByRole("link")).toHaveLength(4);
    await expect(canvas.getByRole("link", { name: /Status & SLA/ })).toHaveAttribute("target", "_blank");
  },
};
