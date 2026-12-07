import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent } from "storybook/test";
import { CodeSnippet, DataTable, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";
import { Button } from "../components/button.js";
import { VisibleViewport } from "../components/visible-viewport.js";
import { visibleLayout } from "../lib/visible-layout.js";

type ViewportPreset = {
  id: string;
  label: string;
  innerHeight: number;
  visible: { height: number; offsetTop: number; scale: number };
};

const VIEWPORT_PRESETS: readonly ViewportPreset[] = [
  { id: "closed", label: "Keyboard closed", innerHeight: 844, visible: { height: 844, offsetTop: 0, scale: 1 } },
  { id: "keyboard", label: "iOS keyboard open", innerHeight: 844, visible: { height: 510, offsetTop: 0, scale: 1 } },
  { id: "panned", label: "Safari panned", innerHeight: 844, visible: { height: 510, offsetTop: 120, scale: 1 } },
  { id: "zoomed", label: "Pinch zoomed (2×)", innerHeight: 844, visible: { height: 422, offsetTop: 80, scale: 2 } },
];

function LayoutGuidelines() {
  const [presetId, setPresetId] = useState<string>("closed");
  const preset = VIEWPORT_PRESETS.find((p) => p.id === presetId) ?? VIEWPORT_PRESETS[0];
  const computed = preset ? visibleLayout(preset.innerHeight, preset.visible) : undefined;

  return (
    <DocPage
      title="Layout"
      summary="Phone-first responsive layout, keyboard-safe viewports, and one consistent shell frame so every route looks and behaves like one application."
    >
      <VisibleViewport />

      <DocSection
        title="Mobile-first rules (iOS Safari and Android Chrome)"
        description="Design for the phone first, then expand for tablet and desktop—never shrink a desktop popover into a clipped phone overlay."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="1. Thumb zone">
            Keep primary bottom inputs and composers anchored at the bottom in thumb reach, with compact suggestion or
            filter chips immediately above them.
          </RuleCard>
          <RuleCard title="2. Keyboard-safe viewport">
            Set interactiveWidget: &quot;resizes-content&quot; for Android Chrome and mount &lt;VisibleViewport /&gt;
            for iOS Safari so composers and bottom sheets sit above the software keyboard without jumping on pinch zoom.
          </RuleCard>
          <RuleCard title="3. Sheets, not dropdowns">
            Below sm / md, render menus, pickers, and compact 1–3 field dialogs as bottom sheets rather than floating
            popovers. No popover may clip at a viewport edge.
          </RuleCard>
          <RuleCard title="4. Content fits & safe areas">
            Wide tables scroll horizontally with a fade and a sticky first column; code scrolls with a wrap toggle;
            long secondary output collapses. Pad every fixed edge with env(safe-area-inset-*) via --safe-* tokens, and
            keep installed iOS PWA status bars opaque so scroll-edge blur never covers top-bar controls.
          </RuleCard>
        </div>

        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-foreground">Interactive visibleLayout() simulator</h3>
            <p className="text-xs text-muted-foreground">
              See what <code className="font-mono">&lt;VisibleViewport /&gt;</code> publishes on{" "}
              <code className="font-mono">:root</code> for each mobile viewport state (layout height 844 px).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2" data-slot="toolbar">
            {VIEWPORT_PRESETS.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={item.id === presetId ? "default" : "outline"}
                onClick={() => setPresetId(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          <div
            data-testid="viewport-output"
            className="grid gap-3 rounded-md border border-border bg-muted p-3 font-mono text-xs sm:grid-cols-3"
          >
            <div>
              <span className="block text-muted-foreground">--visible-height</span>
              <span className="font-semibold text-foreground">{computed?.visibleHeight ?? "(cleared)"}</span>
            </div>
            <div>
              <span className="block text-muted-foreground">--keyboard-inset</span>
              <span className="font-semibold text-foreground">{computed?.keyboardInset ?? "(cleared)"}</span>
            </div>
            <div>
              <span className="block text-muted-foreground">--sheet-safe-bottom</span>
              <span className="font-semibold text-foreground">{computed?.sheetSafeBottom ?? "(cleared)"}</span>
            </div>
          </div>
        </div>

        <CodeSnippet
          label="Mount VisibleViewport once in your root layout"
          code={`import { VisibleViewport } from "@angleos/ui";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <VisibleViewport />
        {children}
      </body>
    </html>
  );
}`}
        />
      </DocSection>

      <DocSection
        title="App shell and frame consistency"
        description="Every screen sits inside the same shell frame so navigation controls, gutters, titles, and content widths never drift from route to route."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="Shell controls live in the shell">
            Render sidebar triggers and collapsed corner toolbars once in the shell layout. Individual pages never
            re-render, move, or hand-offset them with ad-hoc ml-, pl-, top-, or left- utilities.
          </RuleCard>
          <RuleCard title="Standard gutters and column widths">
            Give the main column consistent gutters (16 px below md, 24 px from md, plus safe areas). Inside it, centre
            pages at one of four named widths (narrow, reading, wide, full)—never invent per-page max-width values.
          </RuleCard>
          <RuleCard title="Consistent page header">
            Use one PageHeader pattern: optional back link or eyebrow above, one h1 title, and right-aligned actions
            that wrap cleanly beneath the title on narrow phones.
          </RuleCard>
          <RuleCard title="Cross-route layout audit">
            Audit every route at desktop, tablet, and phone widths (e.g. 1440, 1024, 820, and 390 px) in light and dark
            schemes: shell elements stay within 1 px across routes of the same variant, and initial CLS stays at or
            below 0.01.
          </RuleCard>
        </div>

        <DataTable
          headers={["Task", "Container", "Why"]}
          rows={[
            ["Create or full edit of a top-level object", "Page", "Room for multi-section forms, deep linking, and back navigation"],
            [
              "Edit, rename, or share (1–3 fields)",
              "ResponsiveDialog",
              "Centered Dialog from md up; bottom Sheet on phones",
            ],
            ["Irreversible action (delete, revoke, leave)", "ConfirmDialog", "Focused warning with explicit verb button"],
          ]}
        />
      </DocSection>

      <DocSection
        title="One component per job"
        description="Avoid ad-hoc list rows, overflow menus, search fields, and form footers. Reuse one primitive per job and delete duplicates in the same change."
      >
        <DataTable
          headers={["Job", "Pattern", "Key behaviour"]}
          rows={[
            ["List of objects", "ItemGroup + Item", "Bordered or plain rows; whole row link with independent row actions"],
            ["Row or page overflow", "ActionMenu + MoreButton", "One consistent ⋯ trigger; bottom sheet on phones"],
            ["Searching a list", "SearchInput", "Search icon, clear button when non-empty, Escape clears"],
            ["Search + filters", "FilterBar", "Search fills free width; filters sit at end; search gets own row on phones"],
            ["Mutually exclusive filter", "SegmentedControl", "One segment always selected; all options in view"],
            ["Resource status", "StatusBadge", "Five semantic statuses (failed, attention, running, done, neutral)"],
            ["Form footer buttons", "FormActions", "Primary first, secondary next, status text last; sticky on phones"],
          ]}
        />

        <DoDont
          doContent="Build every page inside the shared shell frame with named column widths, standard PageHeader, and bottom sheets below md."
          dontContent="Never hand-offset page content around fixed sidebar buttons, never pick one-off max-w-[...] widths, and never ship a duplicate button, menu, or list-row pattern."
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Layout",
  component: LayoutGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof LayoutGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    const out = canvas.getByTestId("viewport-output");
    await expect(out).toHaveTextContent("844px");
    await expect(out).toHaveTextContent("0px");

    await userEvent.click(canvas.getByRole("button", { name: "iOS keyboard open" }));
    await expect(out).toHaveTextContent("510px");
    await expect(out).toHaveTextContent("334px");

    await userEvent.click(canvas.getByRole("button", { name: "Safari panned" }));
    await expect(out).toHaveTextContent("214px");

    await userEvent.click(canvas.getByRole("button", { name: "Pinch zoomed (2×)" }));
    await expect(out).toHaveTextContent("(cleared)");

    await userEvent.click(canvas.getByRole("button", { name: "iOS keyboard open" }));
    await expect(out).toHaveTextContent("334px");
  },
};
