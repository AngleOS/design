import type { Meta, StoryObj } from "@storybook/react-vite";
import { Search, Settings } from "lucide-react";
import { expect } from "storybook/test";
import { CodeSnippet, DataTable, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";
import { Button } from "../components/button.js";

function AccessibilityGuidelines() {
  return (
    <DocPage
      title="Accessibility"
      summary="Accessibility is enforced automatically on every theme and viewport: WCAG AA contrast, keyboard focus, explicit labels, 44 px touch targets, and reduced motion."
    >
      <DocSection
        title="Interactive semantics specimen"
        description="Every control announces its role and name, shows a visible focus ring from --ring, and preserves native semantics."
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="a11y-demo-search" className="text-sm font-medium text-foreground">
              Filter projects
            </label>
            <div className="flex flex-wrap items-center gap-2" data-slot="toolbar">
              <div className="relative flex-1 sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="a11y-demo-search"
                  type="search"
                  placeholder="Search by name"
                  className="h-(--control) w-full rounded-lg border border-input bg-background pr-3 pl-9 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
                />
              </div>
              <Button variant="outline" size="icon" aria-label="Workspace settings">
                <Settings aria-hidden="true" />
              </Button>
              <Button asChild variant="secondary">
                <a href="#keyboard-navigation">Keyboard docs</a>
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Notice: the search input has an explicit <code className="font-mono">&lt;label htmlFor&gt;</code> and 16 px
            text on small viewports, the icon button carries <code className="font-mono">aria-label</code>, and the link
            uses <code className="font-mono">asChild</code> so it stays a native{" "}
            <code className="font-mono">&lt;a&gt;</code>.
          </p>
        </div>
      </DocSection>

      <DocSection title="Requirements">
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="WCAG AA contrast across every theme">
            Maintain at least 4.5:1 contrast for normal text and 3:1 for large text and UI boundaries in every theme and
            both light and dark schemes. Check muted text on muted surfaces and destructive text on tinted backgrounds.
          </RuleCard>
          <RuleCard title="Keyboard navigation and focus">
            Keep a clear :focus-visible ring (--ring) on every interactive element, maintain logical DOM tab order,
            close popovers/dialogs/sheets with Escape, clear search inputs with Escape, and support arrow keys in lists
            and segmented controls.
          </RuleCard>
          <RuleCard title="Never autofocus into a mobile keyboard">
            Opening a drawer, sidebar, or sheet on a phone must not autofocus a search input—popping the virtual
            keyboard hides half the list before the user sees it.
          </RuleCard>
          <RuleCard title="Touch targets and no hover-only actions">
            Interactive targets are at least 44 × 44 px on coarse pointers (via --control or an ::after hit area). Never
            hide required row actions behind :hover alone; reveal them on pointer-coarse or place them in an accessible
            ActionMenu.
          </RuleCard>
        </div>

        <DataTable
          headers={["Area", "Standard", "How it is verified"]}
          rows={[
            ["Contrast & ARIA", "WCAG 2.1 AA across all themes & schemes", "Storybook a11y addon (test: error) + checkThemeContrast"],
            ["Form labels", "Every input, checkbox, and radio has an associated label", "Biome a11y/noLabelWithoutControl"],
            ["Touch & pointer", "44 px targets, touch-action: manipulation, no hover-only UI", "Playwright mobile WebKit & Chromium tests"],
            ["Motion & text scale", "prefers-reduced-motion: reduce + rem typography", "Reduced-motion media query + root % scaling"],
          ]}
        />

        <DoDont
          doContent="Use native <button> for actions, <a href> (via asChild) for navigation, aria-label on icon-only controls, and aria-hidden='true' on decorative icons."
          dontContent="Never attach onClick to a <div> or <span>, never remove focus outlines without a visible replacement, and never rely on colour alone to communicate status."
        />
      </DocSection>

      <DocSection
        title="Lint and CI configuration"
        description="Pair Storybook's axe checks with Biome's label lint rule so accessibility regressions fail before review."
      >
        <CodeSnippet
          label="biome.json (recommended accessibility rule)"
          code={`{
  "linter": {
    "rules": {
      "a11y": {
        "noLabelWithoutControl": {
          "level": "error",
          "options": {
            "inputComponents": ["Checkbox", "RadioGroupItem", "Switch"]
          }
        }
      }
    }
  }
}`}
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Accessibility",
  component: AccessibilityGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AccessibilityGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    const input = canvas.getByLabelText("Filter projects");
    await expect(input).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Workspace settings" })).toBeVisible();
    const link = canvas.getByRole("link", { name: "Keyboard docs" });
    await expect(link).toHaveAttribute("href", "#keyboard-navigation");
  },
};
