import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { fonts, preloadHtml, preloadLinks, type FontName } from "@angleos/brand/fonts";
import { CodeSnippet, DataTable, DocPage, DocSection, RuleCard } from "./doc-page.js";

// The brand's font preloads (@angleos/brand/fonts, design#231). Every face name here comes from the brand's data, so
// this wiring names no font itself (tests/angle-names.mjs).
const latin = fonts.filter((f) => f.subset === "latin");
const sans = latin.find((f) => f.cdn)!.family;
const critical = latin.filter((f) => f.family === sans && (f.weight === 400 || f.weight === 600)).map((f) => f.name) as FontName[];
const list = critical.map((n) => JSON.stringify(n)).join(", ");
const file = (name: FontName) => latin.find((f) => f.name === name)!.file;
const camel = (name: FontName) => name.replace(/^[^-]+-/, "").replace(/^./, (c) => c.toLowerCase());

const ASTRO = `---
import { preloadHtml } from "@angleos/brand/fonts";
${critical.map((n) => `import ${camel(n)} from "@angleos/brand/fonts/${file(n)}?url";`).join("\n")}
const preloads = preloadHtml({
  critical: [${list}],
  urls: { ${critical.map((n) => `${JSON.stringify(n)}: ${camel(n)}`).join(", ")} },
});
---
<head>
  <Fragment set:html={preloads} />
</head>`;

const NEXT = `// app/layout.tsx, with @import "@angleos/brand/cdn-fonts.css" in globals.css
import { preloadLinks } from "@angleos/brand/fonts";

const fontPreloads = preloadLinks({ critical: [${list}], source: "cdn" });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {fontPreloads.map((link) => <link key={link.href} {...link} />)}
      </head>
      <body>{children}</body>
    </html>
  );
}`;

const HTML = `<!-- angle-brand fonts public/fonts, in the build -->
${preloadHtml({ critical })}
<link rel="stylesheet" href="/fonts/fonts.css">`;

function FontLoadingGuidelines() {
  return (
    <DocPage
      title="Font loading"
      summary="A font that only a stylesheet names is requested once that stylesheet has downloaded and parsed, so it arrives last. Name the first screen's faces in the HTML with @angleos/brand/fonts and they download alongside the stylesheet."
    >
      <DocSection title="Rules">
        <div className="grid gap-4 sm:grid-cols-2">
          <RuleCard title="Two or three faces">
            Preload the body text&apos;s regular weight and the heading weight, plus the display face when the first
            screen shows it. Each preload shares the first round trips with the page&apos;s CSS and images.
          </RuleCard>
          <RuleCard title="The URL the stylesheet loads">
            A preload is reused only when its href is exactly the URL the @font-face names; otherwise the font downloads
            twice. Take the links from the same source as the stylesheet: the CDN, the copied files, or the
            bundler&apos;s URLs.
          </RuleCard>
          <RuleCard title="Always crossorigin">
            Fonts are fetched in CORS mode even from the page&apos;s own origin. preloadLinks sets crossOrigin to
            anonymous on every link; a hand-written one needs it too.
          </RuleCard>
          <RuleCard title="Swap onto the fallback">
            The brand&apos;s @font-face rules use font-display: swap, and each stack names a fallback resized to the
            font&apos;s metrics, so a face that isn&apos;t preloaded swaps in without moving the text.
          </RuleCard>
        </div>
      </DocSection>

      <DocSection
        title="The faces"
        description="Each preload is the face's Latin subset, the file an English page loads. The CDN serves the sans and mono families; the display face comes only from the package."
      >
        <DataTable
          headers={["Name", "Family", "Weight", "On the CDN"]}
          rows={latin.map((f) => [
            <code key="name" className="font-mono text-xs">{f.name}</code>,
            f.family,
            String(f.weight),
            f.cdn ? "Yes" : "No",
          ])}
        />
      </DocSection>

      <DocSection title="In each framework">
        <CodeSnippet label="Astro: the layout's head, with @angleos/brand/fonts.css in the global stylesheet" code={ASTRO} />
        <CodeSnippet label="Next.js: the root layout, with the CDN's stylesheet" code={NEXT} />
        <CodeSnippet label="Plain HTML on a static host" code={HTML} />
      </DocSection>
    </DocPage>
  );
}

const meta = {
  title: "Foundations/Font loading",
  component: FontLoadingGuidelines,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof FontLoadingGuidelines>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Guidelines: Story = {
  play: async ({ canvas }) => {
    await expect(critical).toHaveLength(2);
    for (const f of latin) await expect(canvas.getByText(f.name)).toBeInTheDocument();
    const html = canvas.getByText((_, el) => el?.tagName === "CODE" && el.textContent === HTML);
    for (const link of preloadLinks({ critical })) await expect(html.textContent).toContain(`href="${link.href}"`);
  },
};
