import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { DataTable, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";

function VoiceAndCopyGuidelines() {
  return (
    <DocPage
      title="Voice and Copy"
      summary="Brand-neutral UX writing principles for clear, direct interfaces. A product's brand tone, personality, and identity copy live in its own brand package."
    >
      <DocSection
        title="Core principles"
        description="Good interface copy gets out of the way: every label tells the user what happens next in as few plain words as possible."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="Specific verb labels">
            Name the exact action a button performs (&quot;Delete project&quot;, &quot;Save changes&quot;, &quot;Try
            again&quot;). Avoid generic verbs (&quot;OK&quot;, &quot;Submit&quot;, &quot;Yes&quot;) that force the user
            to re-read the paragraph above.
          </RuleCard>
          <RuleCard title="Status only when it matters">
            Do not show ambient &quot;Ready&quot; badges when everything is working normally. Surface status when a
            resource is starting, running, waiting, expiring soon, degraded, or failed—with live progress or ETA when
            available.
          </RuleCard>
          <RuleCard title="One line per picker row">
            Menu items, model pickers, and option rows carry a concise name and at most one short description on a
            single line. Drop redundant product prefixes inside the app itself; keep full names in external settings,
            galleries, and receipts.
          </RuleCard>
          <RuleCard title="Explain disabled states and risks">
            When a toggle or action is disabled, state the concrete reason (&quot;Disabled by workspace policy&quot;).
            Destructive actions state what will be lost, and elevated modes remain unmistakable without sounding
            alarming.
          </RuleCard>
        </div>
      </DocSection>

      <DocSection
        title="Status vocabulary"
        description="Map every item's lifecycle to one of five consistent status semantics so badges mean the same thing across every list and detail view."
      >
        <DataTable
          headers={["Status", "When to use", "Example labels"]}
          rows={[
            [
              <code key="failed" className="font-mono text-xs text-destructive">
                failed
              </code>,
              "An action or run stopped with an error that needs recovery.",
              "Failed, Delivery error, Invalid key",
            ],
            [
              <code key="attention" className="font-mono text-xs">
                attention
              </code>,
              "Working now, but action is needed soon to avoid interruption.",
              "Expires soon, Action required, Rate limited",
            ],
            [
              <code key="running" className="font-mono text-xs">
                running
              </code>,
              "Active work in progress; pair with live progress or ETA.",
              "Running, Starting (~40s), Syncing",
            ],
            [
              <code key="done" className="font-mono text-xs">
                done
              </code>,
              "Completed successfully when completion itself is noteworthy.",
              "Completed, Verified, Connected",
            ],
            [
              <code key="neutral" className="font-mono text-xs text-muted-foreground">
                neutral
              </code>,
              "Inactive, historical, or quiet states that do not demand attention.",
              "Paused, Expired, Revoked, Draft",
            ],
          ]}
        />
      </DocSection>

      <DocSection title="Copy examples">
        <DataTable
          headers={["Context", "Prefer", "Avoid"]}
          rows={[
            ["Confirmation button", "Delete API key", "OK / Yes"],
            ["Idle status", "(omit badge)", "Ready · Active"],
            ["Network failure", "You're offline. Check your connection and try again.", "TypeError: Failed to fetch"],
            ["In-app selector", "Fast — Quick answers", "Acme Fast — quick answers · Ready"],
            ["Filtered empty list", "No runs match \"billing\". Clear filters.", "No data"],
          ]}
        />

        <DoDont
          doContent="Write short, active sentences in sentence case. Keep brand personality and voice rules in your brand package so shared UI copy stays clean and portable."
          dontContent="Never repeat the product name on every in-app control, never stack two-line labels into toolbar pills, and never expose raw HTTP codes or stack traces to end users."
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Voice and Copy",
  component: VoiceAndCopyGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof VoiceAndCopyGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Voice and Copy" })).toBeVisible();
    await expect(canvas.getByText("Status vocabulary")).toBeVisible();
    await expect(canvas.getByText("Delete API key")).toBeVisible();
  },
};
