import { Button, Card, CardDescription, CardHeader, CardTitle, Heading, Link, Text } from "@angleos/ui/email";
import { Layout } from "../layout.js";
import type { EmailTheme } from "../theme.js";
import type { Template } from "./template.js";

export interface WelcomeStep {
  /** What to do: "Invite your team". */
  title: string;
  /** Why, or how, in a sentence. */
  description?: string;
  /** Where to do it. */
  url?: string;
}

export interface WelcomeProps {
  /** The reader's first name, where the app has it. */
  name?: string;
  /** The address the account was made with, the one the email goes to. */
  email: string;
  /** Where the reader starts: the app, or its first page. */
  url: string;
  /** Up to three first things to do, one card each. */
  steps?: readonly WelcomeStep[];
  /** Help or docs, for a question. */
  helpUrl?: string;
  lang?: string;
}

function subject({ name }: WelcomeProps, theme: EmailTheme) {
  return name ? `Welcome to ${theme.name}, ${name}` : `Welcome to ${theme.name}`;
}

function preheader({ email, steps }: WelcomeProps) {
  return steps?.length ? `Your account for ${email} is ready. Here's where to start.` : `Your account for ${email} is ready.`;
}

function Welcome(props: WelcomeProps & { theme: EmailTheme }) {
  const { theme, email, url, steps, helpUrl, lang } = props;
  return (
    <Layout
      theme={theme}
      lang={lang}
      subject={subject(props, theme)}
      preheader={preheader(props)}
      reason={`You got this email because someone made a new account at ${theme.name} with ${email}.`}
    >
      <Heading>{subject(props, theme)}</Heading>
      <Text className="mt-4">Your account for {email} is ready.</Text>
      <Button href={url} className="mt-6">
        {`Open ${theme.name}`}
      </Button>
      {steps?.length ? (
        <>
          <Heading variant="headline" className="mt-10">
            Where to start
          </Heading>
          {steps.map((step) => (
            <Card key={step.title} className="mt-4">
              <CardHeader>
                <CardTitle as="h3">{step.url ? <Link href={step.url}>{step.title}</Link> : step.title}</CardTitle>
                {step.description && <CardDescription>{step.description}</CardDescription>}
              </CardHeader>
            </Card>
          ))}
        </>
      ) : null}
      {helpUrl && (
        <Text className="mt-8">
          Questions? Start with <Link href={helpUrl}>the help pages</Link>.
        </Text>
      )}
      <Text variant="footnote" tone="muted" className="mt-8" htmlOnly>
        If the button doesn't work, paste this link into your browser: <Link href={url}>{url}</Link>
      </Text>
    </Layout>
  );
}

export const welcome: Template<WelcomeProps> = {
  name: "welcome",
  subject,
  preheader,
  Email: Welcome,
  sample: {
    name: "Ada",
    email: "ada@example.com",
    url: "https://anglehq.net/app",
    steps: [
      { title: "Invite your team", description: "Projects are shared with everyone you invite.", url: "https://anglehq.net/app/team" },
      { title: "Start a project", description: "Pick a template or start from a blank page.", url: "https://anglehq.net/app/new" },
      { title: "Get the app", description: "On iPhone, iPad and Mac.", url: "https://anglehq.net/download" },
    ],
    helpUrl: "https://anglehq.net/help",
  },
};
