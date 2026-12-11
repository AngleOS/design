import { Button, Callout, Heading, KeyValue, type KeyValueRow, Link, Text } from "@angleos/ui/email";
import { Layout } from "../layout.js";
import type { EmailTheme } from "../theme.js";
import type { Template } from "./template.js";

/** What happened to the account. */
export type SecurityEvent = "new-sign-in" | "password-changed" | "email-changed" | "two-step-off" | "passkey-added";

export interface SecurityAlertProps {
  event: SecurityEvent;
  /** The account's address, the one the email goes to. For `email-changed`, the old address. */
  email: string;
  /** For `email-changed`: the address the account uses now. */
  newEmail?: string;
  /** When it happened: "14:02 UTC on 10 December 2026". */
  at: string;
  /** The device and browser, as the reader would recognise them: "Firefox on macOS". */
  device?: string;
  /** Where, roughly: "near Toronto, Canada". */
  location?: string;
  ipAddress?: string;
  /** Where the reader secures the account if it wasn't them: sign out everywhere, change the password. */
  secureUrl: string;
  lang?: string;
}

const events: Record<SecurityEvent, { title: (theme: EmailTheme) => string; what: (p: SecurityAlertProps, theme: EmailTheme) => string }> = {
  "new-sign-in": {
    title: (theme) => `New sign-in to your ${theme.name} account`,
    what: ({ email }) => `Someone signed in to your account, ${email}, on a device it hadn't been used on before.`,
  },
  "password-changed": {
    title: (theme) => `Your ${theme.name} password was changed`,
    what: ({ email }) => `The password for ${email} was changed.`,
  },
  "email-changed": {
    title: (theme) => `Your ${theme.name} email address was changed`,
    what: ({ email, newEmail }) =>
      `Your account's email address was changed from ${email}${newEmail ? ` to ${newEmail}` : ""}. Mail about the account now goes to the new address.`,
  },
  "two-step-off": {
    title: () => "Two-step verification was turned off",
    what: ({ email }) => `Two-step verification was turned off for ${email}. Signing in now takes only the password.`,
  },
  "passkey-added": {
    title: () => "A passkey was added to your account",
    what: ({ email }) => `A new passkey can now sign in to ${email}.`,
  },
};

function subject(props: SecurityAlertProps, theme: EmailTheme) {
  return events[props.event].title(theme);
}

function preheader({ at }: SecurityAlertProps) {
  return `At ${at}. If it was you, there's nothing to do.`;
}

function SecurityAlert(props: SecurityAlertProps & { theme: EmailTheme }) {
  const { theme, event, email, at, device, location, ipAddress, secureUrl, lang } = props;
  const rows: KeyValueRow[] = [{ label: "When", value: at }];
  if (device) rows.push({ label: "Device", value: device });
  if (location) rows.push({ label: "Where", value: location });
  if (ipAddress) rows.push({ label: "IP address", value: ipAddress });
  return (
    <Layout
      theme={theme}
      lang={lang}
      subject={subject(props, theme)}
      preheader={preheader(props)}
      reason={`You got this email because a security setting changed on the ${theme.name} account for ${email}. These emails can't be turned off.`}
    >
      <Heading>{events[event].title(theme)}</Heading>
      <Text className="mt-4">{events[event].what(props, theme)}</Text>
      <KeyValue rows={rows} className="mt-6" />
      <Text className="mt-6">If this was you, there's nothing to do.</Text>
      <Callout variant="caution" title="Wasn't you?" className="mt-8">
        Someone else may be able to get into your account. Secure it now: you can sign out every device and change
        your password there.
      </Callout>
      <Button href={secureUrl} className="mt-6">
        Secure your account
      </Button>
      <Text variant="footnote" tone="muted" className="mt-8" htmlOnly>
        If the button doesn't work, paste this link into your browser: <Link href={secureUrl}>{secureUrl}</Link>
      </Text>
    </Layout>
  );
}

export const securityAlert: Template<SecurityAlertProps> = {
  name: "security-alert",
  subject,
  preheader,
  Email: SecurityAlert,
  sample: {
    event: "new-sign-in",
    email: "ada@example.com",
    at: "14:02 UTC on 10 December 2026",
    device: "Firefox on macOS",
    location: "near Toronto, Canada",
    ipAddress: "203.0.113.42",
    secureUrl: "https://anglehq.net/account/security?token=sample-token",
  },
};
