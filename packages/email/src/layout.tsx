import { EmailDocument, EmailSection, Footer, Logo, Text } from "@angleos/ui/email";
import type * as React from "react";
import type { EmailTheme } from "./theme.js";

export interface LayoutProps {
  theme: EmailTheme;
  /** The subject: the document's title when the email is opened in a browser. */
  subject: string;
  /** The line a client shows beside the subject in the inbox. */
  preheader: string;
  /** Why the reader got this email, for the footer. */
  reason: React.ReactNode;
  lang?: string;
  dir?: "ltr" | "rtl";
  children: React.ReactNode;
}

/** Every email: the logo, the body, and a footer with why it was sent, the sender and its postal address. */
export function Layout({ theme, subject, preheader, reason, lang, dir, children }: LayoutProps) {
  return (
    <EmailDocument tokens={theme.tokens} title={subject} preview={preheader} lang={lang} dir={dir}>
      <EmailSection className="px-6 pt-8 pb-8">
        <Logo {...theme.logo} href={theme.url} align="center" />
      </EmailSection>
      <EmailSection className="px-6 pb-8">{children}</EmailSection>
      <EmailSection className="px-6 pb-10">
        <Footer>
          <Text variant="footnote" tone="muted">
            {reason}
          </Text>
          <Text variant="footnote" tone="muted" className="mt-2">
            {theme.address ? `${theme.name}, ${theme.address}` : theme.name}
          </Text>
        </Footer>
      </EmailSection>
    </EmailDocument>
  );
}
