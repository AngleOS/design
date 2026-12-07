import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { faqPageJsonLd, JsonLd, organizationJsonLd, serializeJsonLd } from "./json-ld.js";

const sampleData = organizationJsonLd({
  name: "Example Corp",
  url: "https://example.com/",
  logo: "https://example.com/icon.svg",
});

const meta = {
  title: "Marketing/JsonLd",
  component: JsonLd,
  parameters: { layout: "padded" },
  args: { data: sampleData },
} satisfies Meta<typeof JsonLd>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OrganizationPreview: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      <JsonLd data={args.data} />
      <pre className="overflow-x-auto rounded-xl border border-border bg-muted p-4 font-mono text-xs text-foreground">
        {JSON.stringify(args.data, null, 2)}
      </pre>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const script = canvasElement.querySelector('script[type="application/ld+json"]');
    await expect(script).toBeTruthy();
    const parsed = JSON.parse(script?.textContent ?? "{}");
    await expect(parsed["@type"]).toBe("Organization");
    await expect(parsed.name).toBe("Example Corp");
    await expect(serializeJsonLd({ text: "</script>" })).not.toContain("</script>");
  },
};

export const FaqSchemaPreview: Story = {
  args: {
    data: faqPageJsonLd([
      { question: "Is it open?", answer: "Yes, every schema follows schema.org." },
    ]),
  },
  render: (args) => (
    <div className="flex flex-col gap-3">
      <JsonLd data={args.data} />
      <pre className="overflow-x-auto rounded-xl border border-border bg-muted p-4 font-mono text-xs text-foreground">
        {JSON.stringify(args.data, null, 2)}
      </pre>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const script = canvasElement.querySelector('script[type="application/ld+json"]');
    const parsed = JSON.parse(script?.textContent ?? "{}");
    await expect(parsed["@type"]).toBe("FAQPage");
    await expect(parsed.mainEntity).toHaveLength(1);
  },
};
