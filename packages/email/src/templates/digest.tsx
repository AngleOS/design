import {
  Badge,
  type BadgeProps,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Heading,
  Link,
  Text,
} from "@angleos/ui/email";
import { Fragment } from "react";
import { Layout } from "../layout.js";
import type { EmailTheme } from "../theme.js";
import { clip, type Template } from "./template.js";

export interface DigestItem {
  /** What it is: "Q3 plan". */
  title: string;
  url: string;
  /** What changed, in a sentence. */
  summary?: string;
  /** Who and when: "Grace Hopper · Tuesday". */
  meta?: string;
  /** A short status beside the title: "New", "Overdue". */
  badge?: { label: string; variant?: BadgeProps["variant"] };
}

export interface DigestSection {
  /** "Mentions", "Due this week". */
  title: string;
  items: readonly DigestItem[];
}

export interface DigestProps {
  /** The stretch of time it covers, as a heading: "This week", "Today", "The week of 7 December". */
  period: string;
  /** A sentence before the sections. */
  intro?: string;
  /** A section with no items is left out. Send a digest only when it has at least one item. */
  sections: readonly DigestSection[];
  /** The app, for everything else. */
  url: string;
  /** The address the email goes to. */
  email: string;
  /** The app's page for choosing which emails the reader gets, and how often. */
  settingsUrl?: string;
  lang?: string;
}

function filled({ sections }: DigestProps) {
  return sections.filter((s) => s.items.length > 0);
}

function count({ sections }: DigestProps) {
  return sections.reduce((n, s) => n + s.items.length, 0);
}

function subject(props: DigestProps, theme: EmailTheme) {
  const n = count(props);
  return `${props.period} in ${theme.name}: ${n} ${n === 1 ? "update" : "updates"}`;
}

function preheader(props: DigestProps) {
  return clip(filled(props).map((s) => `${s.title}: ${s.items.map((i) => i.title).join(", ")}`).join(". ") + ".");
}

function Digest(props: DigestProps & { theme: EmailTheme }) {
  const { theme, period, intro, url, email, settingsUrl, lang } = props;
  return (
    <Layout
      theme={theme}
      lang={lang}
      subject={subject(props, theme)}
      preheader={preheader(props)}
      reason={
        <>
          You got this digest because {email} gets digests from {theme.name}.
          {settingsUrl && (
            <>
              {" "}
              <Link href={settingsUrl}>Choose which emails you get, and how often</Link>.
            </>
          )}
        </>
      }
    >
      <Heading>
        {period} in {theme.name}
      </Heading>
      {intro && <Text className="mt-4">{intro}</Text>}
      {filled(props).map((section, s) => (
        <Fragment key={s}>
          <Heading variant="headline" className="mt-10">
            {section.title}
          </Heading>
          {section.items.map((item, i) => (
            <Card key={i} size="sm" className="mt-3">
              <CardHeader>
                <CardTitle as="h3">
                  <Link href={item.url}>{item.title}</Link>
                  {item.badge && (
                    <>
                      {" "}
                      <Badge variant={item.badge.variant}>{item.badge.label}</Badge>
                    </>
                  )}
                </CardTitle>
                {item.summary && <Text>{item.summary}</Text>}
                {item.meta && <CardDescription>{item.meta}</CardDescription>}
              </CardHeader>
            </Card>
          ))}
        </Fragment>
      ))}
      <Button href={url} className="mt-8">
        {`Open ${theme.name}`}
      </Button>
    </Layout>
  );
}

export const digest: Template<DigestProps> = {
  name: "digest",
  subject,
  preheader,
  Email: Digest,
  sample: {
    period: "This week",
    sections: [
      {
        title: "Mentions",
        items: [
          {
            title: "Q3 plan",
            url: "https://anglehq.net/app/docs/q3-plan#comment-42",
            summary: "Grace Hopper: “Agreed on moving the launch to September.”",
            meta: "Design · Tuesday",
            badge: { label: "New", variant: "secondary" },
          },
          {
            title: "Hiring loop",
            url: "https://anglehq.net/app/docs/hiring-loop#comment-7",
            summary: "Alan Turing asked you to review the take-home task.",
            meta: "People · Wednesday",
          },
        ],
      },
      {
        title: "Due soon",
        items: [
          {
            title: "Publish the release notes",
            url: "https://anglehq.net/app/tasks/318",
            meta: "Due Friday",
            badge: { label: "Overdue", variant: "destructive" },
          },
        ],
      },
    ],
    url: "https://anglehq.net/app",
    email: "ada@example.com",
    settingsUrl: "https://anglehq.net/app/settings/notifications",
  },
};
