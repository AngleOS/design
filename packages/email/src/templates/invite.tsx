import { Button, Heading, Link, Text } from "@angleos/ui/email";
import { Layout } from "../layout.js";
import type { EmailTheme } from "../theme.js";
import type { Template } from "./template.js";

export interface InviteProps {
  /** Who sent the invitation: "Ada Lovelace". */
  inviter: string;
  inviterEmail?: string;
  /** The organisation the invitation is to: "Acme". */
  org: string;
  /** What the reader joins, when it's narrower than the organisation: "Acme's design team". */
  team?: string;
  /** The address the email goes to. */
  email: string;
  /** The link that accepts the invitation. */
  url: string;
  /** How long the invitation lasts: "7 days". */
  validFor: string;
  lang?: string;
}

/** "Acme on Angle", or "Angle" when the organisation is the sender itself. */
function where({ org }: InviteProps, theme: EmailTheme) {
  return org === theme.name ? theme.name : `${org} on ${theme.name}`;
}

function subject(props: InviteProps, theme: EmailTheme) {
  return `${props.inviter} invited you to ${where(props, theme)}`;
}

function preheader({ team, org, validFor }: InviteProps) {
  return `Accept within ${validFor} to join ${team ?? org}.`;
}

function Invite(props: InviteProps & { theme: EmailTheme }) {
  const { theme, inviter, inviterEmail, org, team, email, url, validFor, lang } = props;
  return (
    <Layout
      theme={theme}
      lang={lang}
      subject={subject(props, theme)}
      preheader={preheader(props)}
      reason={`${inviter} sent this invitation to ${email}. If you weren't expecting it, you can ignore this email.`}
    >
      <Heading>Join {where(props, theme)}</Heading>
      <Text className="mt-4">
        {inviter}
        {inviterEmail && ` (${inviterEmail})`} invited you to join {team ?? org}.
      </Text>
      <Button href={url} className="mt-6">
        Accept the invitation
      </Button>
      <Text tone="muted" className="mt-6">
        The invitation expires in {validFor}.
      </Text>
      <Text variant="footnote" tone="muted" className="mt-8" htmlOnly>
        If the button doesn't work, paste this link into your browser: <Link href={url}>{url}</Link>
      </Text>
    </Layout>
  );
}

export const invite: Template<InviteProps> = {
  name: "invite",
  subject,
  preheader,
  Email: Invite,
  sample: {
    inviter: "Ada Lovelace",
    inviterEmail: "ada@example.com",
    org: "Acme",
    email: "grace@example.com",
    url: "https://anglehq.net/invite/accept?token=sample-token",
    validFor: "7 days",
  },
};
