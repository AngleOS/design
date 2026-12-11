// Email/Components: each export of @angleos/ui/email (src/email/components.tsx), rendered to HTML by React Email's
// render() as an email package renders it, in the theme @angleos/email's templates use, and shown in a sandboxed
// iframe. Light or dark follows the 🌙. Every prop is a control.
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useEffect, useState } from "react";
import { render } from "react-email";
import { expect, waitFor } from "storybook/test";
import { emailKit } from "virtual:email-kit";
import {
  Button,
  type ButtonProps,
  Callout,
  type CalloutProps,
  Code,
  Divider,
  EmailDocument,
  type EmailDocumentProps,
  EmailSection,
  Footer,
  Heading,
  type HeadingProps,
  Image,
  type ImageProps,
  Link,
  Logo,
  type LogoProps,
  Text,
  type TextProps,
} from "../../src/email/components.js";
import { useStoryTheme } from "../brand-slots.js";
import { expectAccessibleEmail } from "./axe.js";
import { EmailFrame } from "./viewer.js";

const { tokens, logo, url } = emailKit.theme;

/** `children` rendered as an email: in EmailDocument and, unless `bare`, a padded EmailSection. */
function EmailPreview({
  name,
  bare,
  document,
  children,
}: {
  name: string;
  bare?: boolean;
  document?: Omit<EmailDocumentProps, "tokens" | "children">;
  children: ReactNode;
}) {
  const { scheme } = useStoryTheme();
  const [html, setHtml] = useState<string>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let live = true;
    render(
      <EmailDocument tokens={tokens} title={name} {...document}>
        {bare ? children : <EmailSection className="px-6 py-8">{children}</EmailSection>}
      </EmailDocument>,
    ).then(
      (out) => live && (setHtml(out), setError(undefined)),
      (e: unknown) => live && setError(String(e)),
    );
    return () => {
      live = false;
    };
  });
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!html) return null;
  return <EmailFrame html={html} scheme={scheme} width="desktop" title={`${name}, as an email`} />;
}

const meta = {
  title: "Email/Components",
  parameters: { layout: "padded" },
  afterEach: expectAccessibleEmail({ piece: true }),
} satisfies Meta;
export default meta;

/** The email's document, once the iframe has loaded it: render() is async, and on a cold CI runner the first one takes
 * longer than waitFor's default second. */
async function emailDocument(canvasElement: HTMLElement): Promise<Document> {
  let doc: Document | undefined;
  await waitFor(() => {
    doc = canvasElement.querySelector("iframe")?.contentDocument ?? undefined;
    expect(doc?.body?.childElementCount).toBeGreaterThan(0);
  }, { timeout: 10_000 });
  return doc!;
}

const textVariants = ["title", "headline", "body", "callout", "footnote", "caption"] as const;
const tones = ["default", "muted", "danger", "success"] as const;

type DocumentArgs = Omit<EmailDocumentProps, "tokens" | "children">;

/** The document every email renders in. `preview` is the inbox's preview text, hidden in the body. */
export const EmailDocumentStory: StoryObj<DocumentArgs> = {
  name: "EmailDocument",
  args: { title: "Your sign-in code", preview: "Enter the code where you asked to sign in.", lang: "en", dir: "ltr" },
  argTypes: { dir: { control: "inline-radio", options: ["ltr", "rtl"] } },
  render: (args) => (
    <EmailPreview name="EmailDocument" bare document={args}>
      <EmailSection className="px-6 py-8">
        <Heading>Sign in</Heading>
        <Text className="mt-4">Each email is one 600 px column on the theme's background.</Text>
      </EmailSection>
    </EmailPreview>
  ),
  play: async ({ canvasElement, args }) => {
    const doc = await emailDocument(canvasElement);
    await expect(doc.documentElement.lang).toBe(args.lang);
    await expect(doc.documentElement.dir).toBe(args.dir);
    await expect(doc.title).toBe(args.title);
  },
};

/** A block of the column; `className` takes spacing utilities. */
export const EmailSectionStory: StoryObj<{ className: string; children: string }> = {
  name: "EmailSection",
  args: { className: "px-6 py-8", children: "A section padded 24 px at the sides and 32 px above and below." },
  render: ({ className, children }) => (
    <EmailPreview name="EmailSection" bare>
      <EmailSection className={className}>
        <Text>{children}</Text>
      </EmailSection>
    </EmailPreview>
  ),
};

export const HeadingStory: StoryObj<HeadingProps & { children: string }> = {
  name: "Heading",
  args: { variant: "title", tone: "default", children: "Sign in to your account" },
  argTypes: {
    variant: { control: "inline-radio", options: ["title", "headline"] },
    as: { control: "inline-radio", options: ["h1", "h2", "h3"] },
    tone: { control: "inline-radio", options: tones },
  },
  render: (args) => (
    <EmailPreview name="Heading">
      <Heading {...args} />
    </EmailPreview>
  ),
  play: async ({ canvasElement, args }) => {
    const doc = await emailDocument(canvasElement);
    await expect(doc.querySelector(args.as ?? (args.variant === "headline" ? "h2" : "h1"))?.textContent).toBe(args.children);
  },
};

export const TextStory: StoryObj<TextProps & { children: string }> = {
  name: "Text",
  args: {
    variant: "body",
    tone: "default",
    htmlOnly: false,
    children: "This link signs you in as ada@example.com. It works once, for 10 minutes.",
  },
  argTypes: {
    variant: { control: "select", options: textVariants },
    tone: { control: "inline-radio", options: tones },
  },
  render: (args) => (
    <EmailPreview name="Text">
      <Text {...args} />
    </EmailPreview>
  ),
};

export const LinkStory: StoryObj<{ href: string; children: string }> = {
  name: "Link",
  args: { href: "https://example.com/auth/verify?token=sample", children: "https://example.com/auth/verify?token=sample" },
  render: ({ href, children }) => (
    <EmailPreview name="Link">
      <Text variant="footnote" tone="muted">
        If the button doesn't work, paste this link into your browser: <Link href={href}>{children}</Link>
      </Text>
    </EmailPreview>
  ),
  play: async ({ canvasElement, args }) => {
    const doc = await emailDocument(canvasElement);
    await expect(doc.querySelector("p a")?.getAttribute("href")).toBe(args.href);
  },
};

export const DividerStory: StoryObj<{ className: string }> = {
  name: "Divider",
  args: { className: "my-6" },
  render: ({ className }) => (
    <EmailPreview name="Divider">
      <Text>Above the hairline.</Text>
      <Divider className={className} />
      <Text>Below it.</Text>
    </EmailPreview>
  ),
};

export const CalloutStory: StoryObj<CalloutProps & { children: string }> = {
  name: "Callout",
  args: { variant: "info", title: "Didn't ask to sign in?", children: "You can ignore this email." },
  argTypes: { variant: { control: "inline-radio", options: ["info", "caution", "destructive"] } },
  render: (args) => (
    <EmailPreview name="Callout">
      <Callout {...args} />
    </EmailPreview>
  ),
};

export const ButtonStory: StoryObj<ButtonProps> = {
  name: "Button",
  args: { href: "https://example.com/auth/verify?token=sample", children: "Sign in", variant: "default", size: "default" },
  argTypes: {
    variant: { control: "inline-radio", options: ["default", "outline", "secondary", "destructive"] },
    size: { control: "inline-radio", options: ["default", "lg"] },
    width: { control: { type: "number", min: 44, step: 4 } },
  },
  render: (args) => (
    <EmailPreview name="Button">
      <Button {...args} />
    </EmailPreview>
  ),
  play: async ({ canvasElement, args }) => {
    const doc = await emailDocument(canvasElement);
    const link = doc.querySelector(`a[href="${args.href}"]`);
    await expect(link?.textContent).toBe(args.children);
    // At least 44 px tall: a touch target on a phone.
    await expect(link!.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  },
};

export const LogoStory: StoryObj<LogoProps> = {
  name: "Logo",
  args: { ...logo, href: url, align: "center" },
  argTypes: { align: { control: "inline-radio", options: ["left", "center"] } },
  render: (args) => (
    <EmailPreview name="Logo">
      <Logo {...args} />
    </EmailPreview>
  ),
  play: async ({ canvasElement, args }) => {
    const doc = await emailDocument(canvasElement);
    await expect(doc.querySelector("img")?.getAttribute("alt")).toBe(args.alt);
  },
};

export const ImageStory: StoryObj<ImageProps> = {
  name: "Image",
  args: {
    // The brand's logo chip as a stand-in picture (384 by 92): any https PNG or JPEG at twice the size it shows at.
    src: "https://cdn.anglehq.net/brand/email/angle-email-logo-chip.png",
    width: 192,
    height: 46,
    alt: "Angle",
    align: "left",
  },
  argTypes: { align: { control: "inline-radio", options: ["left", "center"] } },
  render: (args) => (
    <EmailPreview name="Image">
      <Text>Above the image.</Text>
      <Image {...args} className="mt-6" />
    </EmailPreview>
  ),
  play: async ({ canvasElement, args }) => {
    const doc = await emailDocument(canvasElement);
    const img = doc.querySelector("img");
    await expect(img?.getAttribute("alt")).toBe(args.alt);
    await expect(img?.getAttribute("width")).toBe(String(args.width));
  },
};

export const CodeStory: StoryObj<{ children: string }> = {
  name: "Code",
  args: { children: "482913" },
  render: ({ children }) => (
    <EmailPreview name="Code">
      <Text>Or, in the app or page where you asked, enter this code:</Text>
      <Code className="mt-3">{children}</Code>
    </EmailPreview>
  ),
};

export const FooterStory: StoryObj<{ reason: string; sender: string }> = {
  name: "Footer",
  args: {
    reason: "You got this email because someone asked to sign in as ada@example.com.",
    sender: "Example Ltd, 1 Main St, Springfield",
  },
  render: ({ reason, sender }) => (
    <EmailPreview name="Footer">
      <Footer>
        <Text variant="footnote" tone="muted">
          {reason}
        </Text>
        <Text variant="footnote" tone="muted" className="mt-2">
          {sender}
        </Text>
      </Footer>
    </EmailPreview>
  ),
};
