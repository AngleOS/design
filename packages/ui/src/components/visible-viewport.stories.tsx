import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import { Button } from "./button.js";
import { VisibleViewport } from "./visible-viewport.js";

class FakeVisualViewport extends EventTarget {
  height = 800;
  offsetTop = 0;
  scale = 1;

  change(next: Partial<Pick<FakeVisualViewport, "height" | "offsetTop" | "scale">>, event: "resize" | "scroll") {
    if (next.height !== undefined) this.height = next.height;
    if (next.offsetTop !== undefined) this.offsetTop = next.offsetTop;
    if (next.scale !== undefined) this.scale = next.scale;
    this.dispatchEvent(new Event(event));
  }
}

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
        Publishes <code className="font-mono">--visible-height</code>,{" "}
        <code className="font-mono">--keyboard-inset</code>, and{" "}
        <code className="font-mono">--sheet-safe-bottom</code> on <code className="font-mono">:root</code>.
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
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("button", { name: "Unmount VisibleViewport" })).toBeVisible();
    const root = document.documentElement.style;
    if (window.visualViewport) {
      await expect(root.getPropertyValue("--visible-height")).toMatch(/^\d+px$/);
      await expect(root.getPropertyValue("--keyboard-inset")).toMatch(/^\d+px$/);
      await expect(root.getPropertyValue("--sheet-safe-bottom")).not.toBe("");
    }
  },
};

export const KeyboardLifecycle: Story = {
  args: { initialMounted: false },
  play: async ({ canvas }) => {
    const root = document.documentElement.style;
    const published = (prop: string) => root.getPropertyValue(prop);

    const origVisualViewport = Object.getOwnPropertyDescriptor(window, "visualViewport");
    const origInnerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    const origRaf = window.requestAnimationFrame;
    const origCancelRaf = window.cancelAnimationFrame;
    const origSetProperty = root.setProperty.bind(root);

    const fakeViewport = new FakeVisualViewport();
    const pendingFrames = new Map<number, FrameRequestCallback>();
    let nextFrameId = 1;
    const cancelledFrameIds: number[] = [];
    const setPropertyCalls: [string, string][] = [];

    Object.defineProperty(window, "visualViewport", { configurable: true, value: fakeViewport });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    root.setProperty = ((name: string, value: string | null, priority?: string) => {
      if (name.startsWith("--")) setPropertyCalls.push([name, value ?? ""]);
      return origSetProperty(name, value, priority);
    }) as typeof root.setProperty;

    const flushFrame = () => {
      const entries = [...pendingFrames.entries()];
      pendingFrames.clear();
      for (const [, cb] of entries) cb(16);
    };

    try {
      // 1. Initial publication on mount.
      await userEvent.click(canvas.getByRole("button", { name: "Mount VisibleViewport" }));
      await expect(published("--visible-height")).toBe("800px");
      await expect(published("--keyboard-inset")).toBe("0px");
      await expect(published("--sheet-safe-bottom")).toBe("var(--safe-bottom, env(safe-area-inset-bottom, 0px))");
      await expect(setPropertyCalls.length).toBe(3);

      // Stub rAF after mounting so Storybook/React's own mount frames don't mix into the viewport queue.
      window.requestAnimationFrame = (cb: FrameRequestCallback) => {
        const id = nextFrameId++;
        pendingFrames.set(id, cb);
        return id;
      };
      window.cancelAnimationFrame = (id: number) => {
        cancelledFrameIds.push(id);
        pendingFrames.delete(id);
      };

      // 2. Coalesce rapid resize/scroll events per frame and skip unchanged rounded values.
      setPropertyCalls.length = 0;
      fakeViewport.change({ height: 800.2, offsetTop: 0 }, "scroll");
      fakeViewport.change({ height: 799.8, offsetTop: 10 }, "scroll");
      fakeViewport.change({ height: 800.4, offsetTop: 20 }, "resize");
      await expect(pendingFrames.size).toBe(1);
      flushFrame();
      await expect(setPropertyCalls.length).toBe(0);

      // 3. When only visible height changes (no keyboard), only --visible-height is written.
      fakeViewport.change({ height: 760.4, offsetTop: 0 }, "resize");
      await expect(pendingFrames.size).toBe(1);
      flushFrame();
      await expect(setPropertyCalls).toEqual([["--visible-height", "760px"]]);

      // 4. Software keyboard opens on resize.
      setPropertyCalls.length = 0;
      fakeViewport.change({ height: 500, offsetTop: 0 }, "resize");
      flushFrame();
      await expect(published("--visible-height")).toBe("500px");
      await expect(published("--keyboard-inset")).toBe("300px");
      await expect(published("--sheet-safe-bottom")).toBe("0px");

      // 5. Safari pans the page on scroll while keyboard stays open.
      fakeViewport.change({ height: 500, offsetTop: 120 }, "scroll");
      flushFrame();
      await expect(published("--keyboard-inset")).toBe("180px");

      // 6. Pinch zoom clears published properties so layout stays untouched.
      fakeViewport.change({ height: 400, offsetTop: 120, scale: 2 }, "resize");
      flushFrame();
      await expect(published("--visible-height")).toBe("");
      await expect(published("--keyboard-inset")).toBe("");
      await expect(published("--sheet-safe-bottom")).toBe("");

      // 7. Restore normal scale, schedule a pending animation frame, then unmount:
      //    pending frame is cancelled and all properties are removed.
      fakeViewport.change({ height: 500, offsetTop: 0, scale: 1 }, "resize");
      flushFrame();
      await expect(published("--keyboard-inset")).toBe("300px");

      fakeViewport.change({ height: 600, offsetTop: 0, scale: 1 }, "resize");
      await expect(pendingFrames.size).toBe(1);
      const pendingId = [...pendingFrames.keys()][0];

      window.requestAnimationFrame = origRaf;
      await userEvent.click(canvas.getByRole("button", { name: "Unmount VisibleViewport" }));
      await expect(cancelledFrameIds).toContain(pendingId);
      await expect(published("--visible-height")).toBe("");
      await expect(published("--keyboard-inset")).toBe("");
      await expect(published("--sheet-safe-bottom")).toBe("");
    } finally {
      root.setProperty = origSetProperty;
      window.requestAnimationFrame = origRaf;
      window.cancelAnimationFrame = origCancelRaf;
      if (origVisualViewport) Object.defineProperty(window, "visualViewport", origVisualViewport);
      if (origInnerHeight) Object.defineProperty(window, "innerHeight", origInnerHeight);
      root.removeProperty("--visible-height");
      root.removeProperty("--keyboard-inset");
      root.removeProperty("--sheet-safe-bottom");
    }
  },
};
