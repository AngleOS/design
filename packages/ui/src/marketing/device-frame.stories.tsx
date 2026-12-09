import type { Meta, StoryObj } from "@storybook/react-vite";
import { DeviceFrame } from "./device-frame.js";

function MockSurface({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? "flex w-64 flex-col gap-3 p-4" : "flex min-h-48 flex-col gap-3 p-6"}>
      <div className="h-4 w-36 rounded bg-muted" />
      <div className="h-3 w-full rounded bg-muted/70" />
      <div className="h-3 w-4/5 rounded bg-muted/70" />
      <div className="mt-2 grid grid-cols-2 gap-3">
        <div className="h-20 rounded-lg border border-border bg-card" />
        <div className="h-20 rounded-lg border border-border bg-card" />
      </div>
    </div>
  );
}

const meta = {
  title: "Marketing/DeviceFrame",
  component: DeviceFrame,
  parameters: { layout: "padded" },
  args: {
    kind: "macos",
    title: "Console",
    children: <MockSurface />,
  },
  argTypes: {
    kind: { control: "select", options: ["macos", "windows", "browser", "iphone", "plain"] },
  },
} satisfies Meta<typeof DeviceFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

export const MacOS: Story = {};

export const Browser: Story = {
  args: {
    kind: "browser",
    title: "https://app.example.com/console",
    caption: "The console at app.example.com, where you create and revoke API keys.",
  },
};

export const Windows: Story = {
  args: {
    kind: "windows",
    title: "Console for Windows",
  },
};

export const IPhone: Story = {
  args: {
    kind: "iphone",
    title: undefined,
    children: <MockSurface compact />,
  },
};
