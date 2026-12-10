import { createElement } from "react";
import { render } from "react-email";
import { invite } from "./templates/invite.js";
import { signIn } from "./templates/sign-in.js";
import type { Template } from "./templates/template.js";
import { angleTheme, type EmailTheme } from "./theme.js";

export interface RenderedEmail {
  subject: string;
  /** The text a client shows beside the subject in the inbox. */
  preheader: string;
  html: string;
  /** The plain-text part, for multipart/alternative: the same words and links. */
  text: string;
}

/** Plain text as people read it: headings in their own case, links after their text, images left out. */
const textOptions = {
  wordwrap: 78,
  selectors: [
    { selector: "h1", options: { uppercase: false } },
    { selector: "h2", options: { uppercase: false } },
    { selector: "h3", options: { uppercase: false } },
    { selector: "img", format: "skip" },
  ],
};

/** Renders a template to its subject, HTML and plain text, in a theme (Angle's by default). */
export async function renderEmail<P>(template: Template<P>, props: P, theme: EmailTheme = angleTheme): Promise<RenderedEmail> {
  const element = createElement(template.Email, { ...props, theme });
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true, htmlToTextOptions: textOptions }),
  ]);
  return { subject: template.subject(props, theme), preheader: template.preheader(props, theme), html, text: text.trim() + "\n" };
}

/** Every template, by name. */
export const templates = { "sign-in": signIn, invite } as const;

export type TemplateName = keyof typeof templates;
