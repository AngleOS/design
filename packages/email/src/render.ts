import { createElement, type ReactElement } from "react";
import { render } from "react-email";
import { digest } from "./templates/digest.js";
import { invite } from "./templates/invite.js";
import { notification } from "./templates/notification.js";
import { receipt } from "./templates/receipt.js";
import { securityAlert } from "./templates/security-alert.js";
import { signIn } from "./templates/sign-in.js";
import { verifyEmail } from "./templates/verify-email.js";
import { welcome } from "./templates/welcome.js";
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
  return renderElement(element, template.subject(props, theme), template.preheader(props, theme));
}

/** An email's element as HTML and plain text: what renderEmail() and renderBlocks() both return. */
export async function renderElement(element: ReactElement, subject: string, preheader: string): Promise<RenderedEmail> {
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true, htmlToTextOptions: textOptions }),
  ]);
  return { subject, preheader, html, text: text.trim() + "\n" };
}

/** Every template, by name. */
export const templates = {
  "sign-in": signIn,
  "verify-email": verifyEmail,
  invite,
  welcome,
  "security-alert": securityAlert,
  notification,
  digest,
  receipt,
} as const;

export type TemplateName = keyof typeof templates;
