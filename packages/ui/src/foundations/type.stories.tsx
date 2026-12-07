import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { CodeSnippet, DataTable, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";

const TYPE_SCALE = [
  { token: "text-xs", px: "12 px", use: "Captions, metadata, table column labels, keyboard shortcuts" },
  { token: "text-sm", px: "14 px", use: "Default UI controls, dense lists, helper copy, desktop body" },
  { token: "text-base", px: "16 px", use: "Long-form reading copy and minimum font size for mobile text inputs" },
  { token: "text-lg", px: "18 px", use: "Compact header titles, dialog titles, card section headings" },
  { token: "text-xl", px: "20 px", use: "Section headings inside full pages" },
  { token: "text-2xl", px: "24 px", use: "Default application page header title (h1)" },
  { token: "text-3xl", px: "30 px", use: "Documentation and overview titles" },
  { token: "text-4xl", px: "36 px", use: "Marketing and editorial page titles (tracking-tight)" },
  { token: "text-5xl", px: "48 px", use: "Large editorial display titles" },
  { token: "text-6xl", px: "60 px", use: "Marketing hero display headlines" },
] as const;

function TypeGuidelines() {
  return (
    <DocPage
      title="Type"
      summary="Type follows Tailwind's scale and three semantic font roles. Switch themes in the toolbar to see each brand's sans, mono, and display faces take over."
    >
      <DocSection
        title="Font roles"
        description="Themes define --font-sans, --font-mono, and --font-display. When a theme does not provide a separate display face, --font-display falls back to --font-sans."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
            <span className="font-mono text-xs text-muted-foreground">--font-sans · font-sans</span>
            <p className="font-sans text-2xl font-semibold">Aa Bb Cc 123</p>
            <p className="font-sans text-sm text-muted-foreground">
              Primary UI controls, navigation, forms, and reading prose.
            </p>
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
            <span className="font-mono text-xs text-muted-foreground">--font-mono · font-mono</span>
            <p className="font-mono text-2xl font-semibold">Aa Bb Cc 123</p>
            <p className="text-sm text-muted-foreground">
              Code blocks, inline identifiers, CSS tokens, and tabular metrics.
            </p>
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
            <span className="font-mono text-xs text-muted-foreground">--font-display · font-display</span>
            <p className="font-display text-2xl font-semibold">Aa Bb Cc 123</p>
            <p className="text-sm text-muted-foreground">
              Brand moments and marketing heroes at 18 px and up; never dense UI.
            </p>
          </div>
        </div>
      </DocSection>

      <DocSection
        title="Type scale"
        description="Stay on Tailwind's standard type scale (12 to 60 px). Avoid arbitrary pixel sizes like text-[13px] or text-[15px]."
      >
        <div className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {TYPE_SCALE.map((row) => (
            <div key={row.token} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-6">
              <div className="flex shrink-0 items-baseline gap-3 sm:w-40">
                <span className="font-mono text-xs font-medium text-foreground">{row.token}</span>
                <span className="font-mono text-xs text-muted-foreground">{row.px}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className={`${row.token} truncate font-medium text-foreground`}>The quick brown fox</p>
                <p className="text-xs text-muted-foreground">{row.use}</p>
              </div>
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection title="Rules">
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="One h1 per screen">
            Every screen has a single h1 in its designated frame: a PageHeader (text-2xl, or text-lg in a compact
            header), a centered EmptyState/StatusScreen, a marketing hero, or an auth card. Do not add extra h1
            elements elsewhere on the page.
          </RuleCard>
          <RuleCard title="16 px minimum on touch inputs">
            iOS Safari auto-zooms the viewport whenever a text field under 16 px takes focus. Keep inputs, textareas,
            and selects at text-base (16 px) or max(16px, 1em) on coarse pointers—even when a user selects a smaller
            app text size.
          </RuleCard>
          <RuleCard title="Respect root text scaling">
            Size type in rem so browser font preferences and user text-size settings scale the entire interface
            proportionally. Scale the root html font-size by percentage (e.g. 93.75%, 112.5%, 125%) rather than hard
            pixel overrides.
          </RuleCard>
          <RuleCard title="Semantic prose tokens">
            Map Markdown and long-form .prose styles (--tw-prose-body, --tw-prose-headings, --tw-prose-bullets,
            --tw-prose-borders) to theme tokens (--foreground, --muted-foreground, --border, --muted) rather than fixed
            gray scales that lose contrast on tinted themes.
          </RuleCard>
        </div>

        <DataTable
          headers={["Surface", "Title treatment", "Font role"]}
          rows={[
            ["App page header", "text-2xl font-semibold (text-lg compact)", "--font-sans"],
            ["Marketing / editorial page", "text-4xl font-semibold tracking-tight", "--font-sans"],
            ["Marketing hero", "text-5xl / text-6xl uppercase or wide", "--font-display"],
            ["Code & tokens", "text-xs / text-sm leading-relaxed", "--font-mono"],
          ]}
        />

        <DoDont
          doContent={
            <>
              Pick from Tailwind&apos;s scale (<code className="font-mono text-xs">text-xs</code>,{" "}
              <code className="font-mono text-xs">text-sm</code>, <code className="font-mono text-xs">text-base</code>,{" "}
              <code className="font-mono text-xs">text-2xl</code>) and keep inputs at 16 px on mobile.
            </>
          }
          dontContent={
            <>
              Never write arbitrary pixel sizes (<code className="font-mono text-xs">text-[13px]</code>) or use{" "}
              <code className="font-mono text-xs">font-display</code> for dense labels, table cells, or form controls.
            </>
          }
        />

        <CodeSnippet
          label="Enforce the type scale with @angleos/ui/checks"
          code={`import { assertNoViolations, checkArbitraryScaleValues } from "@angleos/ui/checks";

assertNoViolations(checkArbitraryScaleValues("src"));`}
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Type",
  component: TypeGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof TypeGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Type" })).toBeVisible();
    await expect(canvas.getByText("--font-sans · font-sans")).toBeVisible();
    await expect(canvas.getByText("16 px minimum on touch inputs")).toBeVisible();
  },
};
