// Email/Signature: the email signature in @angleos/brand/signature, as its page and installer render it, in a
// message's white body. It brings no dark mode of its own: each client's dark mode recolours it (signature.js).
import type { Meta, StoryObj } from "@storybook/react-vite";
import { renderSignature, SIGNATURE, type SignatureLogo } from "@angleos/brand/signature";
import { expect, waitFor } from "storybook/test";
import { expectAccessibleEmail } from "./axe.js";
import { EmailFrame } from "./viewer.js";

interface SignatureArgs {
  name: string;
  title: string;
  email: string;
  phones: string[];
  logo: SignatureLogo;
  part: "html" | "text";
}

/** The signature at the foot of a message, as a client shows it. */
function message(html: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Signature</title></head><body style="margin:0;padding:24px;background:#ffffff;color:#000000;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;">${html}</body></html>`;
}

function Signature({ part, ...input }: SignatureArgs) {
  const { html, text } = renderSignature(input);
  if (part === "text") {
    return (
      <pre
        tabIndex={0}
        aria-label="Plain-text signature"
        className="max-w-[80ch] rounded-lg border border-border bg-card p-4 font-mono text-sm whitespace-pre-wrap text-card-foreground"
      >
        {text}
      </pre>
    );
  }
  return <EmailFrame html={message(html)} scheme="light" width="desktop" title="Email signature" />;
}

const meta = {
  title: "Email/Signature",
  component: Signature,
  parameters: { layout: "padded" },
  afterEach: expectAccessibleEmail({ piece: true }),
  args: {
    name: "Ada Lovelace",
    title: "Engineer",
    email: "ada@example.com",
    phones: ["Mobile: 416 555 0100"],
    logo: "chip",
    part: "html",
  },
  argTypes: {
    logo: { control: "inline-radio", options: Object.keys(SIGNATURE.logos) },
    part: { control: "inline-radio", options: ["html", "text"] },
  },
} satisfies Meta<typeof Signature>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Html: Story = {
  name: "HTML",
  play: async ({ canvasElement, args }) => {
    let doc: Document | undefined;
    await waitFor(() => {
      doc = canvasElement.querySelector("iframe")?.contentDocument ?? undefined;
      expect(doc?.querySelector("table")).toBeTruthy();
    }, { timeout: 10_000 });
    await expect(doc!.querySelector(`a[href="mailto:${args.email}"]`)?.textContent).toBe(args.email);
    await expect(doc!.querySelector("img")?.getAttribute("src")).toBe(SIGNATURE.cdn + SIGNATURE.logos[args.logo].file);
  },
};

export const PlainText: Story = {
  args: { part: "text" },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByLabelText("Plain-text signature").textContent).toBe(renderSignature(args).text);
  },
};
