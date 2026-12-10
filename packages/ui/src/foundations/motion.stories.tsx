import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import { CodeSnippet, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";
import { Button } from "../components/button.js";
import { Checkbox } from "../components/checkbox.js";
import { Item, ItemContent, ItemDescription, ItemTitle } from "../components/item.js";
import { Label } from "../components/label.js";
import { Switch } from "../components/switch.js";

function MotionGuidelines() {
  const [reduced, setReduced] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [press, setPress] = useState(true);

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
              reduced ? "transition-none" : "transition-[background-color,opacity] duration-(--duration-base) ease-out"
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

      <DocSection
        title="Press"
        description="On a touch screen, a control shrinks a little under the finger and a row takes its hover colour. The press shows at once and settles back over 150 ms when the finger lifts. A mouse or trackpad gets the hover colour alone, and nothing scales. Open this page on a phone, or under touch emulation, to feel it."
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-2">
            <Switch id="press-switch" checked={press} onCheckedChange={setPress} />
            <Label htmlFor="press-switch">Press feedback</Label>
          </div>
          <div data-testid="press-demo" data-press={press ? undefined : "off"} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button>Save</Button>
              <Button variant="outline">Cancel</Button>
              <div className="flex items-center gap-2">
                <Checkbox id="press-checkbox" defaultChecked />
                <Label htmlFor="press-checkbox">Remember me</Label>
              </div>
            </div>
            <Item href="#press">
              <ItemContent>
                <ItemTitle>A row</ItemTitle>
                <ItemDescription>
                  Lights 60 ms after the finger lands, so a scroll that starts here doesn't flash it.
                </ItemDescription>
              </ItemContent>
            </Item>
          </div>
        </div>

        <CodeSnippet
          label="Turning it off, and giving your own component the same press"
          code={`<html data-press="off">  <!-- the whole site; or on any element, for what is inside it -->

import { cn, pressControl, pressRow } from "@angleos/ui";

<button className={cn(pressControl, "rounded-md bg-primary px-3")} />
<a className={cn(pressRow, "hover:bg-muted press:bg-muted")} />`}
        />

        <CodeSnippet
          label="Motion tokens (styles.css)"
          code={`--duration-fast: 150ms;  /* a state change, a press letting go, a dialog's backdrop */
--duration-base: 200ms;  /* a sheet sliding in or out */
--duration-slow: 250ms;  /* the desktop sidebar collapsing */
--press-scale: 0.97;     /* how far a control shrinks under a finger */
--press-delay: 60ms;     /* how long a row waits before it lights */

<div className="transition-[translate] duration-(--duration-base) ease-spring" />`}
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
            Every control and row answers a finger the moment it lands (the press above, touch-action: manipulation),
            so a tap feels direct without waiting for the network or for iOS's double-tap zoom.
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
    const demo = canvas.getByTestId("press-demo");
    const save = canvas.getByRole("button", { name: "Save" });
    // The press lets go over --duration-fast, and a mouse (this browser's pointer) never scales the control.
    await expect(getComputedStyle(save).transitionDuration).toBe("0.15s");
    await userEvent.pointer({ keys: "[MouseLeft>]", target: save });
    await expect(getComputedStyle(save).scale).toBe("none");
    await userEvent.pointer({ keys: "[/MouseLeft]", target: save });

    await expect(demo).not.toHaveAttribute("data-press");
    await userEvent.click(canvas.getByRole("switch", { name: "Press feedback" }));
    await expect(demo).toHaveAttribute("data-press", "off");
  },
};
