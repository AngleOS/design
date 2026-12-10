import { Button, Callout, Code, Heading, Link, Text } from "@angleos/ui/email";
import { Layout } from "../layout.js";
import type { EmailTheme } from "../theme.js";
import type { Template } from "./template.js";

export interface VerifyEmailProps {
  /** The address to confirm, the one the email goes to. */
  email: string;
  /** The link that confirms it. */
  url: string;
  /** A one-time code to type instead of following the link, where the app offers one. */
  code?: string;
  /** How long the link and code work: "24 hours". */
  validFor: string;
  lang?: string;
}

function subject({ code }: VerifyEmailProps, theme: EmailTheme) {
  return code ? `${code} is your ${theme.name} confirmation code` : `Confirm your email address for ${theme.name}`;
}

function preheader({ code, validFor }: VerifyEmailProps) {
  return code
    ? `Enter the code where you added this address, or use the link. Both work once, for ${validFor}.`
    : `The link works once, for ${validFor}.`;
}

function VerifyEmail(props: VerifyEmailProps & { theme: EmailTheme }) {
  const { theme, email, url, code, validFor, lang } = props;
  return (
    <Layout
      theme={theme}
      lang={lang}
      subject={subject(props, theme)}
      preheader={preheader(props)}
      reason={`You got this email because someone entered ${email} at ${theme.name}.`}
    >
      <Heading>Confirm your email address</Heading>
      <Text className="mt-4">
        Confirm that {email} is yours to use it with {theme.name}.
      </Text>
      <Button href={url} className="mt-6">
        Confirm email address
      </Button>
      {code && (
        <>
          <Text className="mt-8">Or, in the app or page where you added this address, enter this code:</Text>
          <Code className="mt-3">{code}</Code>
        </>
      )}
      <Text tone="muted" className="mt-6">
        {code ? `The link and code work once, for ${validFor}.` : `The link works once, for ${validFor}.`}
      </Text>
      <Callout title="Didn't add this address?" className="mt-8">
        You can ignore this email. Until it's confirmed, the address isn't used for anything.
      </Callout>
      <Text variant="footnote" tone="muted" className="mt-8" htmlOnly>
        If the button doesn't work, paste this link into your browser: <Link href={url}>{url}</Link>
      </Text>
    </Layout>
  );
}

export const verifyEmail: Template<VerifyEmailProps> = {
  name: "verify-email",
  subject,
  preheader,
  Email: VerifyEmail,
  sample: {
    email: "ada@example.com",
    url: "https://anglehq.net/auth/confirm-email?token=sample-token",
    code: "730215",
    validFor: "24 hours",
  },
};
