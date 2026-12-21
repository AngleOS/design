// The Angle email theme for Keycloak (AngleOS/infra keycloak/themes/angle/email; design D-20261211-keycloak-theme):
// the mail the sign-in service sends, drawn with this package's Layout and @angleos/ui/email like every other Angle
// email, as FreeMarker templates Keycloak fills in. Each body below holds a token where Keycloak's value goes;
// keycloakEmailTheme() renders it to HTML and plain text and swaps each token for its FreeMarker expression (React
// would escape the quotes inside them). Keycloak's other emails take its own words inside template.ftl, the same
// layout. scripts/keycloak.mjs writes the files to dist/keycloak/angle/email/ (@angleos/email/keycloak/*).
import { Button, Callout, Heading, KeyValue, Link, Text } from "@angleos/ui/email";
import { createElement, type ReactNode } from "react";
import { render } from "react-email";
import { Layout } from "./layout.js";
import { angleTheme, type EmailTheme } from "./theme.js";

/** Keycloak `event.getDetail("credential_type")` values handled by the credential notices. */
export type KeycloakCredentialType =
  | "password"
  | "otp"
  | "webauthn"
  | "webauthn-passwordless"
  | "recovery-authn-codes";

/** Keycloak required action IDs passed in `requiredActions` to `executeActions.ftl`. */
export type KeycloakRequiredAction =
  | "CONFIGURE_TOTP"
  | "UPDATE_PASSWORD"
  | "UPDATE_PROFILE"
  | "VERIFY_EMAIL"
  | "UPDATE_EMAIL"
  | "TERMS_AND_CONDITIONS"
  | "webauthn-register"
  | "webauthn-register-passwordless"
  | "CONFIGURE_RECOVERY_AUTHN_CODES"
  | "delete_account";

/** Keycloak event identifiers for the `event-*.ftl` security notice templates. */
export type KeycloakEvent =
  | "login_error"
  | "update_password"
  | "update_totp"
  | "remove_totp"
  | "update_credential"
  | "remove_credential";

/** Enum-typed values Keycloak supplies when rendering its FreeMarker email templates. */
export interface KeycloakTemplateProps {
  credential_type: KeycloakCredentialType;
  action: KeycloakRequiredAction;
  event: KeycloakEvent;
}

const credentialLabels: Record<KeycloakCredentialType, string> = {
  password: "Password",
  otp: "Authenticator app",
  webauthn: "Security key",
  "webauthn-passwordless": "Passkey",
  "recovery-authn-codes": "Recovery codes",
};

/** Keycloak's values, as the FreeMarker that writes them. */
export const FTL = {
  link: "${link}",
  validFor: "${linkExpirationFormatter(linkExpiration)}",
  email: "${user.email}",
  newEmail: "${newEmail}",
  realm: "${realmName}",
  // An explicit format with the zone: Keycloak's server runs on UTC, and the reader may not.
  when: '${event.date?string("d MMM yyyy, HH:mm zzz")}',
  ipAddress: "${event.ipAddress}",
  actions: '<#if requiredActions??><#list requiredActions as action>${msg("requiredAction." + action)}<#sep>, </#sep></#list></#if>',
  // Keycloak's credential types in Angle's words: never its identifiers.
  credential:
    '<#switch event.getDetail("credential_type")!"">' +
    Object.entries(credentialLabels)
      .map(([k, label]) => `<#case "${k}">${label}<#break>`)
      .join("") +
    "<#default>Another sign-in method</#switch>",
  accountUrl: "${properties.accountUrl}",
  lang: "${locale.language}",
  nested: "<#nested>",
} as const;
type Key = keyof typeof FTL;

/** The token a body holds in a value's place: letters only, so nothing escapes or wraps it. */
const token = (key: Key) => `kcftl${key}kcftl`;
const T = Object.fromEntries(Object.keys(FTL).map((k) => [k, token(k as Key)])) as Record<Key, string>;

interface KeycloakEmail {
  /** The template's file name, html/<file> and text/<file>. */
  file: string;
  /** The subject's message key, and Angle's wording for it (messages/messages_en.properties). */
  subject: [key: string, text: (theme: EmailTheme) => string];
  preheader: string;
  reason: (theme: EmailTheme) => ReactNode;
  body: (theme: EmailTheme) => ReactNode;
}

function linkFallback(url: string) {
  return (
    <Text variant="footnote" tone="muted" className="mt-8" htmlOnly>
      If the button doesn't work, paste this link into your browser:{" "}
      <Link href={url} className="break-all">
        {url}
      </Link>
    </Text>
  );
}

/** One email that asks the reader to follow a link. */
function linkEmail(o: { title: string; intro: ReactNode; action: string; ignore: [string, string] }) {
  return () => (
    <>
      <Heading>{o.title}</Heading>
      <Text className="mt-4">{o.intro}</Text>
      <Button href={T.link} className="mt-6">
        {o.action}
      </Button>
      <Text tone="muted" className="mt-6">
        The link works once, for {T.validFor}.
      </Text>
      <Callout title={o.ignore[0]} className="mt-8">
        {o.ignore[1]}
      </Callout>
      {linkFallback(T.link)}
    </>
  );
}

/** One security notice: what changed, when and from where, and where to secure the account. */
function securityEmail(o: { title: (theme: EmailTheme) => string; what: string; method?: boolean }) {
  return (theme: EmailTheme) => (
    <>
      <Heading>{o.title(theme)}</Heading>
      <Text className="mt-4">{o.what}</Text>
      <KeyValue
        rows={[
          ...(o.method ? [{ label: "Method", value: T.credential }] : []),
          { label: "When", value: T.when },
          { label: "IP address", value: T.ipAddress },
        ]}
        className="mt-6"
      />
      <Text className="mt-6">If this was you, there's nothing to do.</Text>
      <Callout variant="caution" title="Wasn't you?" className="mt-8">
        Someone else may be able to get into your account. Secure it now: you can sign out every device and change
        your password there.
      </Callout>
      <Button href={T.accountUrl} className="mt-6">
        Secure your account
      </Button>
      {linkFallback(T.accountUrl)}
    </>
  );
}

/** Indefinite article for a brand name ("an Angle account", "a Beta account"). */
const article = (name: string) => (/^[aeiou]/i.test(name.trim()) ? "an" : "a");

const securityReason = (theme: EmailTheme) =>
  `You got this email because a security setting changed on the ${theme.name} account for ${T.email}. These emails can't be turned off.`;

/** Every template Angle draws; Keycloak's others (identity-provider links, organisation invites) use template.ftl. */
export const keycloakEmails: KeycloakEmail[] = [
  {
    file: "email-verification.ftl",
    subject: ["emailVerificationSubject", (t) => `Confirm your email address for ${t.name}`],
    preheader: "The link works once.",
    reason: (t) => `You got this email because someone entered ${T.email} at ${t.name}.`,
    body: (t) =>
      linkEmail({
        title: "Confirm your email address",
        intro: `Confirm that ${T.email} is yours to use it with ${t.name}.`,
        action: "Confirm email address",
        ignore: ["Didn't add this address?", "You can ignore this email. Until it's confirmed, the address isn't used for anything."],
      })(),
  },
  {
    file: "password-reset.ftl",
    subject: ["passwordResetSubject", (t) => `Reset your ${t.name} password`],
    preheader: "Choose a new password. The link works once.",
    reason: (t) => `You got this email because someone asked to reset the password for ${T.email} at ${t.name}.`,
    body: () =>
      linkEmail({
        title: "Reset your password",
        intro: `Someone asked to reset the password for ${T.email}. If it was you, choose a new one.`,
        action: "Choose a new password",
        ignore: ["Didn't ask for this?", "You can ignore this email. Your password stays as it is."],
      })(),
  },
  {
    file: "executeActions.ftl",
    subject: ["executeActionsSubject", (t) => `Finish setting up your ${t.name} account`],
    preheader: "An administrator asked you to update your account. The link works once.",
    reason: (t) => `You got this email because an administrator of the ${t.name} account for ${T.email} asked you to update it.`,
    body: (t) =>
      linkEmail({
        title: "Update your account",
        intro: `An administrator asked you to do this for your ${t.name} account: ${T.actions}.`,
        action: "Update your account",
        ignore: ["Not expecting this?", "You can ignore this email. Nothing changes until you follow the link."],
      })(),
  },
  {
    file: "email-update-confirmation.ftl",
    subject: ["emailUpdateConfirmationSubject", (t) => `Confirm your new email address for ${t.name}`],
    preheader: "The link works once.",
    reason: (t) =>
      `You got this email because someone entered ${T.newEmail} as the new address of ${article(t.name)} ${t.name} account.`,
    body: (t) =>
      linkEmail({
        title: "Confirm your new email address",
        intro: `Confirm ${T.newEmail} to use it for your ${t.name} account from now on.`,
        action: "Confirm new address",
        ignore: ["Didn't ask for this?", "You can ignore this email. The account keeps the address it has."],
      })(),
  },
  {
    file: "email-test.ftl",
    subject: ["emailTestSubject", (t) => `A test email from ${t.name}`],
    preheader: "The sign-in service's mail settings work.",
    reason: (t) => `You got this email because an administrator sent a test from ${t.name}'s sign-in service.`,
    body: (t) => (
      <>
        <Heading>Email works</Heading>
        <Text className="mt-4">
          This is a test from {t.name}'s sign-in service, {T.realm}. If you're reading it, its mail settings work.
        </Text>
      </>
    ),
  },
  {
    file: "event-login_error.ftl",
    subject: ["eventLoginErrorSubject", (t) => `A failed sign-in to your ${t.name} account`],
    preheader: "If it was you, there's nothing to do.",
    // Keycloak sends it for any failed step with a known user: a wrong password, one-time code or passkey, or a lock.
    reason: (t) => `You got this email because someone tried to sign in to the ${t.name} account for ${T.email}.`,
    body: securityEmail({ title: () => "A failed sign-in to your account", what: `Someone tried to sign in to ${T.email} and didn't get in.` }),
  },
  {
    file: "event-update_password.ftl",
    subject: ["eventUpdatePasswordSubject", (t) => `Your ${t.name} password was changed`],
    preheader: "If it was you, there's nothing to do.",
    reason: securityReason,
    body: securityEmail({ title: (t) => `Your ${t.name} password was changed`, what: `The password for ${T.email} was changed.` }),
  },
  {
    file: "event-update_totp.ftl",
    subject: ["eventUpdateTotpSubject", () => "Two-step verification was set up"],
    preheader: "If it was you, there's nothing to do.",
    reason: securityReason,
    body: securityEmail({ title: () => "Two-step verification was set up", what: `An authenticator app can now sign in to ${T.email} with a code.` }),
  },
  {
    file: "event-remove_totp.ftl",
    subject: ["eventRemoveTotpSubject", () => "Two-step verification was turned off"],
    preheader: "If it was you, there's nothing to do.",
    reason: securityReason,
    body: securityEmail({ title: () => "Two-step verification was turned off", what: `Two-step verification was turned off for ${T.email}. Signing in now takes only the password.` }),
  },
  {
    file: "event-update_credential.ftl",
    subject: ["eventUpdateCredentialSubject", (t) => `A sign-in method on your ${t.name} account changed`],
    preheader: "If it was you, there's nothing to do.",
    reason: securityReason,
    body: securityEmail({ title: () => "A sign-in method changed", what: `A sign-in method for ${T.email} was added or changed.`, method: true }),
  },
  {
    file: "event-remove_credential.ftl",
    subject: ["eventRemoveCredentialSubject", (t) => `A sign-in method was removed from your ${t.name} account`],
    preheader: "If it was you, there's nothing to do.",
    reason: securityReason,
    body: securityEmail({ title: () => "A sign-in method was removed", what: `A sign-in method was removed from ${T.email}.`, method: true }),
  },
];

/** Plain text as the other templates write it (render.ts). */
const textOptions = {
  wordwrap: 78,
  selectors: [
    { selector: "h1", options: { uppercase: false } },
    { selector: "h2", options: { uppercase: false } },
    { selector: "img", format: "skip" },
  ],
};

const untoken = (s: string) => s.replace(/kcftl([a-zA-Z]+)kcftl/g, (_, k: Key) => FTL[k]);

async function both(element: React.ReactElement) {
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true, htmlToTextOptions: textOptions })]);
  return { html: untoken(html), text: untoken(text.trim()) + "\n" };
}

/** The theme's files, as `{ path, data }` under email/. */
export async function keycloakEmailTheme(theme: EmailTheme = angleTheme): Promise<{ path: string; data: string }[]> {
  const files: { path: string; data: string }[] = [];
  const messages: string[] = [];
  for (const e of keycloakEmails) {
    const subject = e.subject[1](theme);
    const element = createElement(Layout, { theme, lang: T.lang, subject, preheader: e.preheader, reason: e.reason(theme), children: e.body(theme) });
    const { html, text } = await both(element);
    files.push({ path: `email/html/${e.file}`, data: html });
    files.push({ path: `email/text/${e.file}`, data: `<#ftl output_format="plainText">\n${text}` });
    messages.push(`${e.subject[0]}=${subject.replaceAll("'", "''")}`);
  }
  // Keycloak's other emails: its own words in Angle's layout. Its message bodies are bare <p> and <a>.
  const layout = createElement(Layout, {
    theme,
    lang: T.lang,
    subject: theme.name,
    preheader: "",
    reason: `You got this email from ${theme.name}'s sign-in service.`,
    children: createElement(Text, null, T.nested),
  });
  const { html } = await both(layout);
  files.push({
    path: "email/html/template.ftl",
    // The body takes Text's styles on a <div>: Keycloak's own words are paragraphs, which can't sit inside a <p>.
    data: `<#macro emailLayout>\n${html.replace(/<p\b([^>]*)><#nested><\/p>/, "<div$1><#nested></div>")}\n</#macro>\n`,
  });
  files.push({
    path: "email/theme.properties",
    data:
      "# Generated by AngleOS/design packages/email/src/keycloak.tsx (@angleos/email). Don't edit.\n" +
      "parent=base\n" +
      "# Where the security notices' button goes: the account console.\n" +
      "accountUrl=https://auth.anglehq.net/realms/angle/account\n",
  });
  files.push({
    path: "email/messages/messages_en.properties",
    data: `# Generated by AngleOS/design packages/email/src/keycloak.tsx (@angleos/email). Don't edit.\n${messages.join("\n")}\n`,
  });
  return files;
}
