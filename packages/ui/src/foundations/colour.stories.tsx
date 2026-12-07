import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { CodeSnippet, DataTable, DoDont, DocPage, DocSection, RuleCard } from "../../.storybook/doc-page.js";

const SURFACE_PAIRS = [
  { name: "Page", bg: "bg-background", fg: "text-foreground", tokens: "--background / --foreground" },
  { name: "Card", bg: "bg-card", fg: "text-card-foreground", tokens: "--card / --card-foreground" },
  { name: "Popover", bg: "bg-popover", fg: "text-popover-foreground", tokens: "--popover / --popover-foreground" },
  { name: "Primary", bg: "bg-primary", fg: "text-primary-foreground", tokens: "--primary / --primary-foreground" },
  { name: "Secondary", bg: "bg-secondary", fg: "text-secondary-foreground", tokens: "--secondary / --secondary-foreground" },
  { name: "Muted", bg: "bg-muted", fg: "text-muted-foreground", tokens: "--muted / --muted-foreground" },
  { name: "Accent", bg: "bg-accent", fg: "text-accent-foreground", tokens: "--accent / --accent-foreground" },
  { name: "Sidebar", bg: "bg-sidebar", fg: "text-sidebar-foreground", tokens: "--sidebar / --sidebar-foreground" },
  {
    name: "Sidebar Primary",
    bg: "bg-sidebar-primary",
    fg: "text-sidebar-primary-foreground",
    tokens: "--sidebar-primary / --sidebar-primary-foreground",
  },
  {
    name: "Sidebar Accent",
    bg: "bg-sidebar-accent",
    fg: "text-sidebar-accent-foreground",
    tokens: "--sidebar-accent / --sidebar-accent-foreground",
  },
] as const;

const CHROME_TOKENS = [
  { name: "Border", cls: "border-2 border-border bg-card", token: "--border", role: "Dividers and card outlines" },
  { name: "Input", cls: "border-2 border-input bg-background", token: "--input", role: "Form control edges" },
  { name: "Ring", cls: "border border-border bg-background ring-2 ring-ring ring-offset-2 ring-offset-background", token: "--ring", role: "Keyboard focus outline" },
] as const;

const CHART_TOKENS = [
  { name: "Chart 1", cls: "bg-chart-1", token: "--chart-1" },
  { name: "Chart 2", cls: "bg-chart-2", token: "--chart-2" },
  { name: "Chart 3", cls: "bg-chart-3", token: "--chart-3" },
  { name: "Chart 4", cls: "bg-chart-4", token: "--chart-4" },
  { name: "Chart 5", cls: "bg-chart-5", token: "--chart-5" },
] as const;

function ColourGuidelines() {
  return (
    <DocPage
      title="Colour"
      summary="Components read semantic tokens, never palette classes, hex values, or colour functions. Switch the toolbar theme and scheme to verify every pair holds."
    >
      <DocSection
        title="Semantic surfaces and text"
        description="Every surface token pairs with its foreground token. Switching themes or toggling .dark swaps the entire palette without touching component code."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {SURFACE_PAIRS.map((pair) => (
            <div
              key={pair.name}
              className={`flex items-center justify-between gap-4 rounded-lg border border-border p-4 ${pair.bg} ${pair.fg}`}
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold">{pair.name}</span>
                <span className="font-mono text-xs">{pair.tokens}</span>
              </div>
              <span className="text-sm font-medium">Aa</span>
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection
        title="Destructive states"
        description="Destructive text must pass WCAG AA (4.5:1) both on --background and on its own 10% tint (bg-destructive/10 text-destructive), across every theme and scheme."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-lg border border-border bg-background p-4">
            <span className="text-sm font-medium text-destructive">Destructive on background</span>
            <span className="font-mono text-xs text-muted-foreground">--destructive</span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/10 p-4">
            <span className="text-sm font-medium text-destructive">Destructive on 10% tint</span>
            <span className="font-mono text-xs text-destructive">bg-destructive/10</span>
          </div>
        </div>
      </DocSection>

      <DocSection title="Chrome and data tokens">
        <div className="grid gap-3 sm:grid-cols-3">
          {CHROME_TOKENS.map((item) => (
            <div key={item.name} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
              <div className={`h-8 w-full rounded-md ${item.cls}`} />
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold">{item.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{item.token}</span>
              </div>
              <p className="text-xs text-muted-foreground">{item.role}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-2">
          {CHART_TOKENS.map((chart) => (
            <div key={chart.name} className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3">
              <div className={`h-8 w-full rounded-sm ${chart.cls}`} />
              <span className="font-mono text-xs text-muted-foreground">{chart.token}</span>
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection title="Rules">
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="WCAG AA in every theme">
            Every text/surface pair must reach at least 4.5:1 (3:1 for large text and UI chrome) in light and dark
            schemes. Tune --destructive and --muted-foreground per theme rather than reusing one value everywhere.
          </RuleCard>
          <RuleCard title="Data and document exceptions">
            Chart tokens (--chart-1 through --chart-5) encode data rather than brand chrome and may carry over into
            .dark unchanged. User-authored documents (sandboxed previews, exported charts) may keep a light paper
            ground independent of the active UI theme.
          </RuleCard>
        </div>

        <DataTable
          headers={["Surface", "Required tokens", "Contrast target"]}
          rows={[
            ["Base page", "--background, --foreground, --muted-foreground", ">= 4.5:1"],
            ["Raised surfaces", "--card, --popover (with -foreground)", ">= 4.5:1"],
            ["Actions", "--primary, --secondary, --accent (with -foreground)", ">= 4.5:1"],
            ["Errors & danger", "--destructive on --background and bg-destructive/10", ">= 4.5:1"],
            ["Chrome & focus", "--border, --input, --ring", ">= 3:1 UI chrome"],
          ]}
        />

        <DoDont
          doContent={
            <>
              Use semantic utilities like <code className="font-mono text-xs">bg-muted text-muted-foreground</code>{" "}
              and <code className="font-mono text-xs">border-border</code> so every brand theme and dark mode works
              without overrides.
            </>
          }
          dontContent={
            <>
              Never write Tailwind palette classes (<code className="font-mono text-xs">bg-zinc-950</code>,{" "}
              <code className="font-mono text-xs">text-red-600</code>,{" "}
              <code className="font-mono text-xs">border-black/10</code>), hex literals, or raw{" "}
              <code className="font-mono text-xs">oklch()</code> / <code className="font-mono text-xs">rgb()</code>{" "}
              values in application components.
            </>
          }
        />
      </DocSection>

      <DocSection
        title="Automated checks"
        description="Run the shipped colour and theme contrast checks in your test suite so hard-coded colours and contrast regressions fail CI."
      >
        <CodeSnippet
          label="tests/colour.test.ts"
          code={`import { readFileSync } from "node:fs";
import { assertNoViolations, checkHardCodedColours, checkThemeContrast, checkThemeTokens } from "@angleos/ui/checks";

assertNoViolations(
  checkHardCodedColours("src", {
    allow: ["components/brand/", "lib/theme.ts"],
  }),
);

const themeCss = readFileSync("src/app/theme.css", "utf8");
assertNoViolations([...checkThemeTokens(themeCss), ...checkThemeContrast(themeCss)]);`}
        />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Colour",
  component: ColourGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof ColourGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Colour" })).toBeVisible();
    await expect(canvas.getByText("--background / --foreground")).toBeVisible();
    await expect(canvas.getByText("Destructive on 10% tint")).toBeVisible();
  },
};
