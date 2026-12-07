import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus } from "lucide-react";
import { expect } from "storybook/test";
import { CodeSnippet, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";
import { Button } from "../components/button.js";

const SPACING_STEPS = [
  { step: "0.5", px: "2 px", width: "w-0.5", note: "Hairline tweaks only" },
  { step: "1", px: "4 px", width: "w-1", note: "Tight inline icon gaps" },
  { step: "2", px: "8 px", width: "w-2", note: "Control row gaps (gap-2), compact padding" },
  { step: "3", px: "12 px", width: "w-3", note: "Compact card / list row padding" },
  { step: "4", px: "16 px", width: "w-4", note: "Phone gutters, standard card padding" },
  { step: "6", px: "24 px", width: "w-6", note: "Desktop gutters (>= md), section padding" },
  { step: "8", px: "32 px", width: "w-8", note: "Major group separation, desktop --control" },
  { step: "12", px: "48 px", width: "w-12", note: "Editorial section rhythm" },
] as const;

const RADII = [
  { name: "rounded-sm", token: "calc(var(--radius) * 0.6)" },
  { name: "rounded-md", token: "calc(var(--radius) * 0.8)" },
  { name: "rounded-lg", token: "var(--radius)" },
  { name: "rounded-xl", token: "calc(var(--radius) * 1.4)" },
  { name: "rounded-2xl", token: "calc(var(--radius) * 1.8)" },
] as const;

function SpacingGuidelines() {
  return (
    <DocPage
      title="Spacing"
      summary="Every gap, padding, and control height follows Tailwind's 4 px scale and the shared --control layout grid so controls in a row always share one height and centre line."
    >
      <DocSection
        title="4 px spacing scale"
        description="Use Tailwind's 4 px spacing increments (2 px / 0.5 only for hairline tweaks). Never introduce arbitrary pixel spacing like p-[13px] or gap-[7px]."
      >
        <div className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {SPACING_STEPS.map((item) => (
            <div key={item.step} className="flex items-center gap-4 px-4 py-2.5 text-sm">
              <span className="w-10 shrink-0 font-mono text-xs font-semibold text-foreground">{item.step}</span>
              <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">{item.px}</span>
              <div className="flex w-20 shrink-0 items-center">
                <div className={`h-3 rounded-xs bg-primary ${item.width}`} />
              </div>
              <span className="text-xs text-muted-foreground">{item.note}</span>
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection
        title="Control height grid (--control)"
        description="Every default control in a row shares --control: 32 px (2rem) with a mouse, 44 px (2.75rem) on a coarse touch pointer. Variants and active states never change a control's height."
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div
            data-slot="toolbar"
            data-testid="control-row"
            className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background p-2"
          >
            <Button variant="default">Send</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="outline" size="icon" aria-label="Add attachment">
              <Plus />
            </Button>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            All five controls above sit in a <code className="font-mono">data-slot=&quot;toolbar&quot;</code> row with{" "}
            <code className="font-mono">items-center</code>. Their height comes from{" "}
            <code className="font-mono">--control</code>, so filled, outline, secondary, ghost, and icon controls share
            one vertical centre line on both desktop and touch devices.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="Small controls on touch">
            Compact buttons (xs, sm, icon-xs, icon-sm) keep their compact visual frame on desktop and reach a 44 px tap
            target on coarse pointers via an invisible ::after hit area (or grow to 44 px when borderless ghost buttons
            sit in a row so taps stay apart).
          </RuleCard>
          <RuleCard title="Growing composers and icon alignment">
            A row beside a multiline input uses items-end with a one-line height equal to --control, so single-line
            controls share one centre line and stay anchored as text grows. A message box above a toolbar aligns its
            text with the first button&apos;s icon using (--control - icon) / 2 of horizontal padding.
          </RuleCard>
        </div>

        <DoDont
          doContent={
            <>
              Choose height from the component&apos;s <code className="font-mono text-xs">size</code> variant (
              <code className="font-mono text-xs">&lt;Button size=&quot;sm&quot;&gt;</code>,{" "}
              <code className="font-mono text-xs">size=&quot;icon&quot;</code>) so every device gets the right touch
              target automatically.
            </>
          }
          dontContent={
            <>
              Never hard-code control heights (<code className="font-mono text-xs">h-9</code>,{" "}
              <code className="font-mono text-xs">size-8</code>, <code className="font-mono text-xs">min-h-11</code>) in{" "}
              <code className="font-mono text-xs">className</code> on a Button or Input—rows misalign as soon as the
              pointer is coarse.
            </>
          }
        />
      </DocSection>

      <DocSection
        title="Corner radius scale"
        description="Every radius utility derives proportionally from the active theme's --radius token. Switch to Saltmarsh in the toolbar to see the whole scale soften together."
      >
        <div className="grid gap-3 sm:grid-cols-5">
          {RADII.map((r) => (
            <div key={r.name} className="flex flex-col items-center gap-2 rounded-lg border border-border bg-card p-4">
              <div className={`h-12 w-full border-2 border-primary bg-muted ${r.name}`} />
              <span className="font-mono text-xs font-medium text-foreground">{r.name}</span>
              <span className="text-center font-mono text-xs text-muted-foreground">{r.token}</span>
            </div>
          ))}
        </div>

        <CodeSnippet
          label="Enforce spacing and control-size rules with @angleos/ui/checks"
          code={`import { assertNoViolations, checkArbitraryScaleValues, checkControlSizeOverrides } from "@angleos/ui/checks";

assertNoViolations([
  ...checkArbitraryScaleValues("src"),
  ...checkControlSizeOverrides("src"),
]);`}
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Spacing",
  component: SpacingGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SpacingGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    const row = canvas.getByTestId("control-row");
    const buttons = Array.from(row.querySelectorAll("button"));
    await expect(buttons.length).toBe(5);

    const boxes = buttons.map((b) => b.getBoundingClientRect());
    const first = boxes[0];
    await expect(first).toBeDefined();
    if (!first) return;
    const firstCentre = first.top + first.height / 2;
    for (const box of boxes) {
      await expect(Math.abs(box.height - first.height)).toBeLessThanOrEqual(1);
      await expect(Math.abs(box.top + box.height / 2 - firstCentre)).toBeLessThanOrEqual(1);
    }
  },
};
