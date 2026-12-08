// The welcome page's section cards (Welcome.mdx): Foundations, Components and Blocks, each with a live mini-render in
// the toolbar's theme and a link into its part of the sidebar, over the brand's line motif.
import { Motif } from "@angleos/brand/react";
import { Callout } from "../src/docs/index.js";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Switch } from "../src/index.js";
import { useStoryTheme } from "./brand-slots.js";

const sections = [
  {
    title: "Foundations",
    description: "Colour, type, spacing, layout, motion, voice and accessibility: the rules every screen follows.",
    story: "foundations-colour--guidelines",
    preview: () => (
      <div className="flex items-end gap-3">
        <div className="flex gap-1.5" aria-hidden="true">
          {["bg-primary", "bg-secondary", "bg-accent", "bg-muted", "bg-foreground"].map((swatch) => (
            <span key={swatch} className={`size-8 rounded-md border border-border ${swatch}`} />
          ))}
        </div>
        <span className="font-display text-2xl leading-none">Aa</span>
      </div>
    ),
  },
  {
    title: "Components",
    description: "The primitives an app is built from: buttons, fields, dialogs, menus, lists, the app shell.",
    story: "components-button--default",
    preview: () => (
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm">Save</Button>
        <Button size="sm" variant="outline">
          Cancel
        </Button>
        <Badge variant="secondary">New</Badge>
        <Switch aria-label="Example switch" defaultChecked />
        <Input aria-label="Example field" placeholder="Search" className="h-8 w-32" />
      </div>
    ),
  },
  {
    title: "Blocks",
    description: "Whole sections for sites and docs: heroes, pricing, FAQs, footers, callouts and share cards.",
    story: "marketing-hero--default",
    preview: () => (
      <Callout variant="tip" title="Tip" className="text-sm">
        Blocks take their logo and art through slots.
      </Callout>
    ),
  },
];

export function WelcomeSections() {
  const { scheme } = useStoryTheme();
  return (
    <div className="relative isolate my-10 overflow-hidden rounded-xl border border-border bg-background p-6 text-foreground">
      <Motif
        color={scheme === "dark" ? "pear" : "castleton"}
        peak={0.35}
        width={680}
        height={680}
        className="pointer-events-none absolute -right-24 -bottom-24 -z-10 size-[min(90vw,520px)] opacity-40"
      />
      <ul className="grid gap-4 md:grid-cols-3">
        {sections.map(({ title, description, story, preview: Preview }) => (
          <li key={title} className="flex">
            <Card className="w-full">
              <CardHeader>
                <CardTitle>
                  <a href={`./?path=/story/${story}`} target="_top" className="underline-offset-4 hover:underline">
                    {title}
                  </a>
                </CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
              <CardContent>
                <Preview />
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
