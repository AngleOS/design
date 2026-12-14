import * as React from "react";
import {
  FaqList,
  FeatureGrid,
  PostArticle,
  PostCard,
  PostIndex,
  PostList,
  SiteFooter,
  SiteHeader,
  type LinkComponent,
} from "../src/marketing/index.js";
import { createMdxComponents, DocsCard, StaticAwareLink } from "../src/docs/index.js";
import {
  grammarName,
  Grid,
  Heading,
  highlight,
  HStack,
  Input,
  InputGroupInput,
  type InputPreset,
  Item,
  ItemTitle,
  type LinkComponent as CoreLinkComponent,
  prefersReducedMotion,
  RadioGroupFieldSet,
  type RadioGroupFieldSetLayout,
  type RadioGroupOption,
  Stack,
  type TableHeaderAlign,
  type TableHeaderColumn,
  type TableHeaderColumnInput,
  TableHeaderRow,
  Text,
  type Token,
  useReducedMotion,
  VStack,
} from "../src/index.js";

// Compile-time type assertions checked by `npm run typecheck` (`tsc --noEmit`).
type Assert<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

// --- LinkComponent assignability ---

interface UrlObject {
  pathname?: string | null;
  query?: Record<string, string>;
}

type NextLikeLinkProps = Omit<React.ComponentPropsWithoutRef<"a">, "href"> & {
  href: string | UrlObject;
  prefetch?: boolean | null;
  replace?: boolean;
  scroll?: boolean;
};

// Mirrors `next/link` (ForwardRefExoticComponent with required `href: string | UrlObject`).
declare const NextLikeLink: React.ForwardRefExoticComponent<
  NextLikeLinkProps & React.RefAttributes<HTMLAnchorElement>
>;

// Plain function component with required `href: string`.
function StrictHrefLink({
  href,
  children,
  ...props
}: Omit<React.ComponentPropsWithoutRef<"a">, "href"> & { href: string }) {
  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}

// Component requiring an extra non-anchor prop must NOT be assignable to LinkComponent.
declare function IncompatibleLink(props: { to: string; children?: React.ReactNode }): React.ReactNode;

const nativeAnchor: LinkComponent = "a";
const nextLink: LinkComponent = NextLikeLink;
const strictHrefLink: LinkComponent = StrictHrefLink;
// @ts-expect-error incompatible required prop `to`
const badLink: LinkComponent = IncompatibleLink;

void nativeAnchor;
void nextLink;
void strictHrefLink;
void badLink;

// The root entry exports the same LinkComponent type, for an app that wraps Item.
type _CoreLinkComponent = Assert<Equal<CoreLinkComponent, LinkComponent>>;

// Verify every marketing & docs component accepts NextLikeLink directly as `linkComponent`.
export function LinkComponentConsumerCheck() {
  return (
    <>
      <SiteHeader
        brand="Acme"
        links={[{ label: "Docs", href: "/docs" }]}
        primaryAction={<a href="/start">Start</a>}
        linkComponent={NextLikeLink}
      />
      <SiteFooter
        columns={[{ title: "Company", links: [{ label: "About", href: "/about" }] }]}
        linkComponent={NextLikeLink}
      />
      <FeatureGrid
        items={[{ title: "Fast", description: "Instant", link: { label: "More", href: "/more" } }]}
        linkComponent={NextLikeLink}
      />
      <FaqList
        items={[{ question: "Q?", answer: "A.", more: { label: "Docs", href: "/docs" } }]}
        linkComponent={NextLikeLink}
      />
      <PostCard
        post={{ slug: "a", title: "A", summary: "B", date: "2026-12-07", href: "/blog/a" }}
        linkComponent={NextLikeLink}
      />
      <PostList
        posts={[{ slug: "a", title: "A", summary: "B", date: "2026-12-07", href: "/blog/a" }]}
        linkComponent={NextLikeLink}
      />
      <PostIndex
        title="Blog"
        posts={[{ slug: "a", title: "A", summary: "B", date: "2026-12-07", href: "/blog/a" }]}
        linkComponent={NextLikeLink}
      />
      <PostArticle
        title="A"
        date="2026-12-07"
        back={{ label: "Blog", href: "/blog" }}
        linkComponent={NextLikeLink}
      >
        Body
      </PostArticle>
      <DocsCard title="Quickstart" href="/docs/quickstart" linkComponent={NextLikeLink} />
      <StaticAwareLink href="/docs/quickstart" linkComponent={NextLikeLink}>
        Quickstart
      </StaticAwareLink>
      <Item href="/docs" linkComponent={NextLikeLink}>
        <ItemTitle>Docs</ItemTitle>
      </Item>
    </>
  );
}

// --- createMdxComponents return type ---

function CustomAnchor({
  href,
  prefetch,
  children,
}: {
  href: string;
  prefetch?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <a href={href} data-prefetch={prefetch ? "1" : undefined}>
      {children}
    </a>
  );
}

const defaultMdx = createMdxComponents();
const overriddenMdx = createMdxComponents({
  a: CustomAnchor,
  Badge: ({ label }: { label: string }) => <span>{label}</span>,
});

// Overriding `a` replaces its type instead of intersecting with default `mdxComponents.a`.
type _DefaultHasH2 = Assert<Equal<typeof defaultMdx.h2, typeof overriddenMdx.h2>>;
type _OverrideReplacesA = Assert<Equal<typeof overriddenMdx.a, typeof CustomAnchor>>;
type _OverrideAddsBadge = Assert<Equal<Parameters<typeof overriddenMdx.Badge>[0], { label: string }>>;

export function MdxComponentsConsumerCheck() {
  const { h2: H2, a: A, Badge } = overriddenMdx;
  const { a: DefaultA } = defaultMdx;
  return (
    <>
      <H2>Heading</H2>
      <A href="/docs" prefetch>
        Docs
      </A>
      <DefaultA href="/docs">Default</DefaultA>
      <Badge label="New" />
    </>
  );
}

// --- Layout and text: `as` takes the element's own props, and only the elements each one stands for ---

export function LayoutConsumerCheck() {
  return (
    <VStack as="form" action="/save" gap={{ base: "sm", md: "lg" }} padding="md">
      <Stack direction={{ base: "column", md: "row" }} as="section" aria-label="Filters" />
      <HStack as="nav" justify="between" />
      <Grid as="ul" columns={{ base: 1, md: 3 }} gap="md" />
      <Text as="label" htmlFor="name" variant="callout" tone="muted" />
      <Heading level={1} variant="title" />
      {/* @ts-expect-error a span isn't a layout element */}
      <VStack as="span" />
      {/* @ts-expect-error a div has no action: only as="form" does */}
      <VStack action="/save" />
      {/* @ts-expect-error 4 isn't a step of the spacing scale */}
      <HStack gap={4} />
      {/* @ts-expect-error 13 columns is more than the grid has classes for */}
      <Grid columns={13} />
      {/* @ts-expect-error a heading is a Heading, not Text as="h1" */}
      <Text as="h1" />
      {/* @ts-expect-error a Heading's level comes from where it sits; `as` isn't how to change it */}
      <Heading as="h3" />
    </VStack>
  );
}

// --- Input presets: one of the named ones, on Input and InputGroupInput alike ---

export function PresetChecks() {
  return (
    <>
      <Input preset="one-time-code" />
      <InputGroupInput preset="email" autoComplete="username" />
      {/* @ts-expect-error "password" isn't a preset: say which one, current-password or new-password */}
      <Input preset="password" />
    </>
  );
}

type _PresetNames = Assert<
  Equal<
    InputPreset,
    | "email"
    | "username"
    | "current-password"
    | "new-password"
    | "one-time-code"
    | "tel"
    | "name"
    | "street-address"
    | "postal-code"
  >
>;

type _UseReducedMotion = Assert<Equal<typeof useReducedMotion, () => boolean>>;
type _PrefersReducedMotion = Assert<Equal<typeof prefersReducedMotion, () => boolean>>;
type _GrammarName = Assert<Equal<typeof grammarName, (language: string) => string | null>>;
type _Highlight = Assert<Equal<typeof highlight, (code: string, language: string) => Promise<Token[][] | null>>>;
type _Token = Assert<Equal<Token, { content: string; style: React.CSSProperties }>>;

// --- RadioGroupFieldSet: generic inference from options and empty-string initial controlled value ---

type _RadioLayout = Assert<Equal<RadioGroupFieldSetLayout, "vertical" | "card">>;

export function RadioGroupFieldSetChecks() {
  type Reason = "bug" | "billing";
  const options: readonly RadioGroupOption<Reason>[] = [
    { value: "bug", label: "Bug" },
    { value: "billing", label: "Billing" },
  ];
  const [value, setValue] = React.useState<Reason | "">("");

  return (
    <>
      <RadioGroupFieldSet
        legend="Reason"
        options={options}
        value={value}
        onValueChange={(next) => {
          const typed: Reason = next;
          setValue(typed);
        }}
        layout="card"
      />
      <RadioGroupFieldSet
        legend="Reason"
        options={options}
        // @ts-expect-error "unknown" is not in Reason | ""
        value="unknown"
      />
      <RadioGroupFieldSet
        legend="Reason"
        options={options}
        // @ts-expect-error only "vertical" and "card" are valid layouts
        layout="grid"
      />
    </>
  );
}

// --- TableHeaderRow: alignment union, mixed shorthand/object columns, no children ---

type _TableHeaderAlign = Assert<Equal<TableHeaderAlign, "left" | "center" | "right">>;

export function TableHeaderRowChecks() {
  const columns: readonly TableHeaderColumnInput[] = [
    "When",
    { label: "Took", align: "right" },
    { label: "Status", align: "center" },
    { label: "Actions", srOnly: true },
  ];
  const col: TableHeaderColumn = { label: "Detail", align: "left" };

  return (
    <table>
      <TableHeaderRow columns={[...columns, col]} />
      <TableHeaderRow
        columns={[
          // @ts-expect-error "justify" is not a valid TableHeaderAlign
          { label: "Bad", align: "justify" },
        ]}
      />
      {/* @ts-expect-error TableHeaderRow takes columns, not children */}
      <TableHeaderRow columns={["When"]}>
        <tr />
      </TableHeaderRow>
    </table>
  );
}
