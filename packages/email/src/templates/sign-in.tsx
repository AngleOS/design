import { Button, Callout, Code, Heading, Link, Text } from "@angleos/ui/email";
import { Layout } from "../layout.js";
import type { EmailTheme } from "../theme.js";
import type { Template } from "./template.js";

export interface SignInProps {
  /** The address the email goes to, the account it signs in to. */
  email: string;
  /** The sign-in link. */
  url: string;
  /** A one-time code to type instead of following the link, where the sign-in offers one. */
  code?: string;
  /** How long the link and code work: "10 minutes". */
  validFor: string;
  /** Where the request came from, as the reader would recognise it: "Firefox on macOS, near Toronto, Canada". */
  requestedFrom?: string;
  /** When: "14:02 UTC on 10 December 2026". */
  requestedAt?: string;
  lang?: string;
}

function subject({ code }: SignInProps, theme: EmailTheme) {
  return code ? `${code} is your ${theme.name} sign-in code` : `Sign in to ${theme.name}`;
}

function preheader({ code, validFor }: SignInProps) {
  return code
    ? `Enter the code where you asked to sign in, or use the link. Both work once, for ${validFor}.`
    : `The link works once, for ${validFor}.`;
}

function SignIn(props: SignInProps & { theme: EmailTheme }) {
  const { theme, email, url, code, validFor, requestedFrom, requestedAt, lang } = props;
  const request = [requestedFrom && `from ${requestedFrom}`, requestedAt && `at ${requestedAt}`].filter(Boolean).join(", ");
  return (
    <Layout
      theme={theme}
      lang={lang}
      subject={subject(props, theme)}
      preheader={preheader(props)}
      reason={`You got this email because someone asked to sign in to ${theme.name} as ${email}.`}
    >
      <Heading>Sign in to {theme.name}</Heading>
      <Text className="mt-4">This link signs you in as {email}.</Text>
      <Button href={url} className="mt-6">
        {`Sign in to ${theme.name}`}
      </Button>
      {code && (
        <>
          <Text className="mt-8">Or, in the app or page where you asked, enter this code:</Text>
          <Code className="mt-3">{code}</Code>
        </>
      )}
      <Text tone="muted" className="mt-6">
        {code ? `The link and code work once, for ${validFor}.` : `The link works once, for ${validFor}.`}
      </Text>
      <Callout title="Didn't ask to sign in?" className="mt-8">
        You can ignore this email.{request && ` The request came ${request}.`}
      </Callout>
      <Text variant="footnote" tone="muted" className="mt-8" htmlOnly>
        If the button doesn't work, paste this link into your browser: <Link href={url}>{url}</Link>
      </Text>
    </Layout>
  );
}

export const signIn: Template<SignInProps> = {
  name: "sign-in",
  subject,
  preheader,
  Email: SignIn,
  sample: {
    email: "ada@example.com",
    url: "https://anglehq.net/auth/verify?token=sample-token",
    code: "482913",
    validFor: "10 minutes",
    requestedFrom: "Firefox on macOS, near Toronto, Canada",
    requestedAt: "14:02 UTC on 10 December 2026",
  },
};
