import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import { CodeSnippet, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";
import { Button } from "../components/button.js";

function MotionGuidelines() {
  const [reduced, setReduced] = useState(false);
  const [expanded, setExpanded] = useState(false);

  return (
    <DocPage
      title="Motion"
      summary="Motion clarifies spatial relationships and confirms taps, never delays work. Every transition respects prefers-reduced-motion and keeps initial layout shift at zero."
    >
      <DocSection
        title="Reduced motion"
        description="When prefers-reduced-motion: reduce is active, sheets, menus, and dialogs appear without sliding or fading, and spinners, shimmers, and pulses hold still."
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2" data-slot="toolbar">
            <Button variant={reduced ? "default" : "outline"} onClick={() => setReduced((v) => !v)}>
              {reduced ? "Reduced motion: on" : "Reduced motion: off"}
            </Button>
            <Button variant="secondary" onClick={() => setExpanded((v) => !v)}>
              {expanded ? "Collapse preview" : "Expand preview"}
            </Button>
          </div>
          <div
            data-testid="motion-preview"
            data-reduced={reduced ? "true" : "false"}
            className={`rounded-md border border-border bg-muted p-4 text-sm text-foreground ${
              reduced ? "transition-none" : "transition-all duration-200 ease-out"
            }`}
          >
            <p className="font-medium">
              {expanded ? "Expanded drawer content" : "Collapsed summary"} ·{" "}
              <span className="font-mono text-xs text-muted-foreground">
                {reduced ? "0.01ms (instant)" : "200ms ease-out"}
              </span>
            </p>
            {expanded ? (
              <p className="mt-2 text-xs text-muted-foreground">
                With reduced motion enabled, state transitions snap immediately while still firing transitionend and
                animationend events so portal unmounts never stall.
              </p>
            ) : null}
          </div>
        </div>

        <CodeSnippet
          label="Why 0.01ms instead of 0s / none"
          code={`@media (prefers-reduced-motion: reduce) {
  *,
  ::before,
  ::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}`}
        />
      </DocSection>

      <DocSection title="Principles">
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="Keep event hooks alive">
            Radix primitives and drawer libraries wait for animationend and transitionend before unmounting closed
            overlays. Setting durations to 0.01ms rather than 0s or animation: none makes transitions visually instant
            without leaving invisible overlays stuck in the DOM.
          </RuleCard>
          <RuleCard title="Zero layout shift (CLS <= 0.01)">
            A page must not jump after first paint. Reserve exact dimensions for async data with skeletons or fixed-size
            containers, and resolve viewport or platform differences in CSS rather than post-hydration JS flashes.
          </RuleCard>
          <RuleCard title="Tactile feedback on touch">
            Interactive controls respond immediately to press (active state, touch-action: manipulation) so taps feel
            direct without waiting for network responses or iOS double-tap zoom delays.
          </RuleCard>
          <RuleCard title="Ambient restraint">
            Keep continuous animations (shimmers, spinners) strictly scoped to active in-progress work, and pause them
            under prefers-reduced-motion. Never add decorative looping motion to working chrome.
          </RuleCard>
        </div>

        <DoDont
          doContent="Use 0.01ms under prefers-reduced-motion: reduce, reserve space for async content, and animate only transform/opacity for sheets and disclosures."
          dontContent="Never animate layout properties (top, left, height) during page load, never ignore prefers-reduced-motion, and never disable animationend events on Radix overlays."
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Motion",
  component: MotionGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof MotionGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    const toggle = canvas.getByRole("button", { name: "Reduced motion: off" });
    await userEvent.click(toggle);
    await expect(canvas.getByRole("button", { name: "Reduced motion: on" })).toBeVisible();
    await expect(canvas.getByTestId("motion-preview")).toHaveAttribute("data-reduced", "true");

    await userEvent.click(canvas.getByRole("button", { name: "Expand preview" }));
    await expect(canvas.getByText(/Expanded drawer content/)).toBeVisible();
  },
};
