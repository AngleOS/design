import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import { Button } from "./button.js";
import { VisibleViewport } from "./visible-viewport.js";

function VisibleViewportHarness({ initialMounted = true }: { initialMounted?: boolean }) {
  const [mounted, setMounted] = useState(initialMounted);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 text-card-foreground">
      {mounted ? <VisibleViewport /> : null}
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium">
          VisibleViewport is <code className="font-mono">{mounted ? "mounted" : "unmounted"}</code>
        </span>
        <Button size="sm" variant="outline" onClick={() => setMounted((v) => !v)}>
          {mounted ? "Unmount VisibleViewport" : "Mount VisibleViewport"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Runs the keyboard engine while mounted: <code className="font-mono">--visible-height</code>,{" "}
        <code className="font-mono">--visible-top</code>, <code className="font-mono">--keyboard-inset</code> and{" "}
        <code className="font-mono">--sheet-safe-bottom</code> on <code className="font-mono">:root</code>. Text fields,
        dialogs and sheets run it themselves; Foundations/Keyboard has pages to try it on a phone.
      </p>
    </div>
  );
}

const meta = {
  title: "Components/VisibleViewport",
  component: VisibleViewportHarness,
} satisfies Meta<typeof VisibleViewportHarness>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { initialMounted: true },
};

export const MountAndUnmount: Story = {
  args: { initialMounted: false },
  play: async ({ canvas }) => {
    const published = (property: string) => document.documentElement.style.getPropertyValue(property);
    await expect(published("--visible-height")).toBe("");

    await userEvent.click(canvas.getByRole("button", { name: "Mount VisibleViewport" }));
    await expect(published("--visible-height")).toBe(`${Math.round(window.visualViewport?.height ?? innerHeight)}px`);
    await expect(published("--visible-top")).toBe("0px");
    await expect(published("--keyboard-inset")).toBe("0px");

    await userEvent.click(canvas.getByRole("button", { name: "Unmount VisibleViewport" }));
    await expect(published("--visible-height")).toBe("");
    await expect(published("--keyboard-inset")).toBe("");
  },
};
