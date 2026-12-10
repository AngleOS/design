import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Heading, Link, Text } from "@angleos/ui/email";
import { Layout } from "../layout.js";
import type { EmailTheme } from "../theme.js";
import type { Template } from "./template.js";

export interface NotificationProps {
  /** What happened, in a line: "Grace Hopper replied to your comment on Q3 plan". The subject and the heading. */
  title: string;
  /** More about it, in a sentence or two. */
  summary?: string;
  /** What was said or made, shown as it is in a card: a comment, a message. */
  quote?: {
    /** Who said it: "Grace Hopper". */
    author?: string;
    /** Where: "Q3 plan · Design". */
    context?: string;
    text: string;
  };
  /** Where to see it. */
  url: string;
  /** The button: "Reply". Default: "View in" and the app's name. */
  action?: string;
  /** The address the email goes to. */
  email: string;
  /** The app's page for choosing which emails the reader gets. */
  settingsUrl?: string;
  lang?: string;
}

function subject({ title }: NotificationProps) {
  return title;
}

function preheader({ summary, quote }: NotificationProps) {
  const line = summary ?? quote?.text ?? "";
  return line.length > 140 ? `${line.slice(0, 139).trimEnd()}…` : line;
}

function Notification(props: NotificationProps & { theme: EmailTheme }) {
  const { theme, title, summary, quote, url, action, email, settingsUrl, lang } = props;
  return (
    <Layout
      theme={theme}
      lang={lang}
      subject={subject(props)}
      preheader={preheader(props)}
      reason={
        <>
          You got this email because {email} gets notifications from {theme.name}.
          {settingsUrl && (
            <>
              {" "}
              <Link href={settingsUrl}>Choose which emails you get</Link>.
            </>
          )}
        </>
      }
    >
      <Heading>{title}</Heading>
      {summary && <Text className="mt-4">{summary}</Text>}
      {quote && (
        <Card className="mt-6">
          {(quote.author || quote.context) && (
            <CardHeader>
              {quote.author && <CardTitle>{quote.author}</CardTitle>}
              {quote.context && <CardDescription>{quote.context}</CardDescription>}
            </CardHeader>
          )}
          <CardContent>
            <Text>{quote.text}</Text>
          </CardContent>
        </Card>
      )}
      <Button href={url} className="mt-6">
        {action ?? `View in ${theme.name}`}
      </Button>
      <Text variant="footnote" tone="muted" className="mt-8" htmlOnly>
        If the button doesn't work, paste this link into your browser: <Link href={url}>{url}</Link>
      </Text>
    </Layout>
  );
}

export const notification: Template<NotificationProps> = {
  name: "notification",
  subject,
  preheader,
  Email: Notification,
  sample: {
    title: "Grace Hopper replied to your comment on Q3 plan",
    quote: {
      author: "Grace Hopper",
      context: "Q3 plan · Design",
      text: "Agreed on moving the launch to September. I'll update the timeline and share it on Friday.",
    },
    url: "https://anglehq.net/app/docs/q3-plan#comment-42",
    action: "Reply",
    email: "ada@example.com",
    settingsUrl: "https://anglehq.net/app/settings/notifications",
  },
};
