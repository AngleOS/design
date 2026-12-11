// The stories every template gets (Email/Templates/<name>), in the files kit.ts writes from @angleos/email's
// `templates`: light, dark and phone width, and the plain-text part. Each plays the email as sent and checks it
// shows as that view should: the theme's own background light and dark, and no sideways scroll at 375 px.
import { Description, Primary, Stories, Title } from "@storybook/addon-docs/blocks";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useArgs } from "storybook/preview-api";
import { expect, waitFor } from "storybook/test";
import { emailKit } from "virtual:email-kit";
import { expectAccessibleEmail } from "./axe.js";
import { ChecksReport, findTemplate, TemplateViewer, type TemplateViewerProps, widths } from "./viewer.js";

/** The meta of a template's stories file; the file sets its title and tags (kit.ts). */
export function templateMeta(template: string) {
  const { subject, kind } = findTemplate(template);
  const how =
    kind === "blocks"
      ? `saved block template (templates/${template}.json) with its sample data, as \`renderBlocks()\``
      : "template with its sample props, as `renderEmail()`";
  return {
    component: TemplateViewer,
    // The view's own switches set the story's args, so the controls and the canvas agree.
    render: function Render(args) {
      const [, update] = useArgs<TemplateViewerProps>();
      return <TemplateViewer {...args} onChange={update} />;
    },
    afterEach: expectAccessibleEmail(),
    args: { template, view: "email", scheme: "light", width: "desktop" },
    argTypes: {
      template: { control: false },
      view: { control: "inline-radio", options: ["email", "text", "html"] },
      scheme: { control: "inline-radio", options: ["light", "dark"] },
      width: { control: "inline-radio", options: Object.keys(widths) },
      onChange: { table: { disable: true } },
    },
    parameters: {
      layout: "fullscreen",
      docs: {
        description: {
          component: `@angleos/email's \`${template}\` ${how} sends it: "${subject}".`,
        },
        page: () => (
          <>
            <Title />
            <Description />
            <Primary />
            <ChecksReport template={template} />
            <Stories />
          </>
        ),
      },
    },
  } satisfies Meta<typeof TemplateViewer>;
}

type Story = StoryObj<typeof TemplateViewer>;

/** The email's document, once the iframe has loaded it: render() is async, and on a cold CI runner the first one takes
 * longer than waitFor's default second. */
async function emailDocument(canvasElement: HTMLElement): Promise<Document> {
  let doc: Document | undefined;
  await waitFor(() => {
    const frame = canvasElement.querySelector("iframe");
    doc = frame?.contentDocument ?? undefined;
    expect(doc?.body?.childElementCount).toBeGreaterThan(0);
  }, { timeout: 10_000 });
  return doc!;
}

const hex = (rgb: string) =>
  `#${(rgb.match(/\d+/g) ?? []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`.toUpperCase();

function expectGround(doc: Document, scheme: "light" | "dark") {
  const ground = doc.defaultView!.getComputedStyle(doc.body).backgroundColor;
  expect(hex(ground)).toBe(emailKit.theme.tokens[scheme].background.toUpperCase());
}

/** At most the frame's width: nothing scrolls sideways. */
function expectFits(doc: Document, width: number) {
  expect(doc.documentElement.clientWidth).toBeLessThanOrEqual(width);
  expect(doc.documentElement.scrollWidth).toBeLessThanOrEqual(doc.documentElement.clientWidth);
}

export const stories = {
  Light: {
    play: async ({ canvasElement }) => {
      const doc = await emailDocument(canvasElement);
      expectGround(doc, "light");
      expectFits(doc, widths.desktop);
    },
  },
  Dark: {
    args: { scheme: "dark" },
    play: async ({ canvasElement }) => {
      const doc = await emailDocument(canvasElement);
      expectGround(doc, "dark");
      expectFits(doc, widths.desktop);
    },
  },
  Mobile: {
    args: { width: "phone" },
    play: async ({ canvasElement }) => {
      const doc = await emailDocument(canvasElement);
      expectGround(doc, "light");
      expectFits(doc, widths.phone);
    },
  },
  PlainText: {
    args: { view: "text" },
    play: async ({ canvas, args }) => {
      const text = canvas.getByLabelText("Plain-text part");
      await expect(text.textContent).toBe(findTemplate(args.template).text);
    },
  },
} satisfies Record<string, Story>;
