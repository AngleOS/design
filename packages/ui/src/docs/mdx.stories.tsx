import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Callout } from "./callout.js";
import { isStaticFileHref, StaticAwareLink } from "./link.js";
import { createMdxComponents } from "./mdx.js";

const mdx = createMdxComponents({ Callout });

function MdxSpecimen() {
  const { h1: H1, h2: H2, h3: H3, p: P, a: A, ul: Ul, li: Li, blockquote: Blockquote, pre: Pre, code: Code, table: Table, thead: Thead, tr: Tr, th: Th, td: Td, hr: Hr } = mdx;
  return (
    <article className="mx-auto max-w-3xl">
      <H1>Getting started with MDX</H1>
      <P>
        Long-form documentation and changelog posts use <Code>mdxComponents</Code> directly, with semantic tokens
        instead of a separate typography plugin. Read the <A href="#schema">schema guide</A> or download{" "}
        <StaticAwareLink href="/openapi.json" className="underline underline-offset-4">
          openapi.json
        </StaticAwareLink>
        .
      </P>
      <Callout variant="tip" title="Zero runtime CSS overrides">
        Inline <Code>code</Code> spans style cleanly without affecting fenced code blocks.
      </Callout>
      <H2>Example request</H2>
      <Pre>
        <Code>{`curl https://api.example.com/v1/health \\\n  -H "Authorization: Bearer $API_KEY"`}</Code>
      </Pre>
      <H3>Key properties</H3>
      <Ul>
        <Li>Predictable heading margins and scroll offsets.</Li>
        <Li>Accessible link contrast across light and dark themes.</Li>
      </Ul>
      <Blockquote>Design tokens keep editorial copy consistent across marketing sites and docs.</Blockquote>
      <Hr />
      <Table>
        <Thead>
          <Tr>
            <Th scope="col">Header</Th>
            <Th scope="col">Purpose</Th>
          </Tr>
        </Thead>
        <tbody>
          <Tr>
            <Td>Authorization</Td>
            <Td>Bearer token scoped to the project.</Td>
          </Tr>
          <Tr>
            <Td>Idempotency-Key</Td>
            <Td>Safely retry write operations.</Td>
          </Tr>
        </tbody>
      </Table>
    </article>
  );
}

const meta = {
  title: "Docs/MdxComponents",
  component: MdxSpecimen,
  parameters: { layout: "padded" },
} satisfies Meta<typeof MdxSpecimen>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Specimen: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("heading", { level: 1, name: "Getting started with MDX" })).toBeVisible();
    await expect(canvas.getByRole("table")).toBeVisible();
    await expect(isStaticFileHref("/openapi.json")).toBe(true);
    await expect(isStaticFileHref("/quickstart/")).toBe(false);
  },
};
