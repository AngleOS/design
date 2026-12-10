import { Button, Divider, Heading, KeyValue, type KeyValueRow, Link, Text } from "@angleos/ui/email";
import { Layout } from "../layout.js";
import type { EmailTheme } from "../theme.js";
import type { Template } from "./template.js";

/** Amounts are strings the app formats in the reader's currency and locale: "$12.00", "12,00 €". */
export interface ReceiptLine {
  /** What was bought: "Pro plan, monthly". */
  description: string;
  /** "10 Dec 2026 – 9 Jan 2027", "3 seats × $4.00". */
  detail?: string;
  amount: string;
}

export interface ReceiptProps {
  /** The receipt's or invoice's number. */
  number: string;
  /** The day it was paid: "10 December 2026". */
  date: string;
  items: readonly ReceiptLine[];
  /** The sum of the items, when tax or a discount follows. */
  subtotal?: string;
  /** Lines between the subtotal and the total: tax, a discount ("−$2.00"), a credit. */
  adjustments?: readonly { label: string; amount: string }[];
  total: string;
  /** "Visa ending in 4242". */
  paymentMethod?: string;
  /** The receipt or invoice online, to download or print. */
  url?: string;
  /** The account's address, the one the email goes to. */
  email: string;
  lang?: string;
}

function subject({ number }: ReceiptProps, theme: EmailTheme) {
  return `Your ${theme.name} receipt ${number}`;
}

function preheader({ total, date, paymentMethod }: ReceiptProps) {
  return `${total} paid on ${date}${paymentMethod ? ` with ${paymentMethod}` : ""}.`;
}

function Receipt(props: ReceiptProps & { theme: EmailTheme }) {
  const { theme, number, date, items, subtotal, adjustments, total, paymentMethod, url, email, lang } = props;
  const details: KeyValueRow[] = [
    { label: "Receipt number", value: number },
    { label: "Paid on", value: date },
  ];
  if (paymentMethod) details.push({ label: "Paid with", value: paymentMethod });
  const totals: KeyValueRow[] = [];
  if (subtotal) totals.push({ label: "Subtotal", value: subtotal });
  for (const a of adjustments ?? []) totals.push({ label: a.label, value: a.amount });
  totals.push({ label: "Total", value: total, strong: true });
  return (
    <Layout
      theme={theme}
      lang={lang}
      subject={subject(props, theme)}
      preheader={preheader(props)}
      reason={`You got this receipt because a payment was made to ${theme.name} for the account ${email}. Keep it for your records.`}
    >
      <Heading>Receipt from {theme.name}</Heading>
      <Text className="mt-4">
        {total} paid on {date}
        {paymentMethod && ` with ${paymentMethod}`}.
      </Text>
      <KeyValue rows={details} className="mt-6" />
      <Divider className="mt-6" />
      <KeyValue
        rows={items.map((i) => ({ label: i.description, detail: i.detail, value: i.amount }))}
        align="right"
        className="mt-6"
      />
      <Divider className="mt-6" />
      <KeyValue rows={totals} align="right" className="mt-6" />
      {url && (
        <>
          <Button href={url} variant="outline" className="mt-8">
            View receipt
          </Button>
          <Text variant="footnote" tone="muted" className="mt-8" htmlOnly>
            If the button doesn't work, paste this link into your browser: <Link href={url}>{url}</Link>
          </Text>
        </>
      )}
    </Layout>
  );
}

export const receipt: Template<ReceiptProps> = {
  name: "receipt",
  subject,
  preheader,
  Email: Receipt,
  sample: {
    number: "2026-0042",
    date: "10 December 2026",
    items: [
      { description: "Pro plan, monthly", detail: "10 Dec 2026 – 9 Jan 2027", amount: "$12.00" },
      { description: "Extra seats", detail: "3 × $4.00", amount: "$12.00" },
    ],
    subtotal: "$24.00",
    adjustments: [{ label: "HST (13%)", amount: "$3.12" }],
    total: "$27.12",
    paymentMethod: "Visa ending in 4242",
    url: "https://anglehq.net/app/billing/receipts/2026-0042",
    email: "ada@example.com",
  },
};
