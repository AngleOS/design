// Email components: thin wrappers that render a recipe's classes (src/recipes) as the markup mail clients read,
// tables and inline styles, so a change to a web component's variant reaches email with no change here.
import type * as React from "react";
import { Children, createContext, use } from "react";
import { Column, Container, Head, Html, Preview, Row, Section } from "react-email";
import { alertDescriptionVariants, alertTitleVariants, alertVariants } from "../recipes/alert.js";
import { badgeVariants } from "../recipes/badge.js";
import { buttonVariants } from "../recipes/button.js";
import {
  cardContentVariants,
  cardDescriptionVariants,
  cardHeaderVariants,
  cardTitleVariants,
  cardVariants,
} from "../recipes/card.js";
import { linkVariants } from "../recipes/link.js";
import { separatorVariants } from "../recipes/separator.js";
import { textVariants } from "../recipes/text.js";
import type { TextTone, TextVariant } from "../layout-props.js";
import { emailClasses } from "./classes.js";
import { cssText, darkOnly, headCss, lightOnly, outlookDarkCss } from "./dark.js";
import { createEmailStyles, type EmailStyles, type ResolveContext, type Resolved, type Vars } from "./styles.js";
import type { EmailTokens } from "./tokens.js";

const StylesContext = createContext<EmailStyles | null>(null);

function useStyles(): EmailStyles {
  const styles = use(StylesContext);
  if (!styles) throw new Error("@angleos/ui/email: render email components inside <EmailDocument>");
  return styles;
}

/** The custom properties an element's children inherit: a Card's --card-spacing, for its parts. */
const VarsContext = createContext<Vars>({});

function useResolved(classes: string, className?: string, data?: ResolveContext["data"]): Resolved {
  const vars = use(VarsContext);
  return useStyles().resolve(className ? `${classes} ${className}` : classes, { data, vars });
}

/** Children one under another, `gap` apart: what a flex column's gap does on the web. */
function Stack({ gap, children }: { gap?: string; children: React.ReactNode }) {
  const items = Children.toArray(children);
  return (
    <Section style={{ width: "100%" }}>
      {items.map((child, i) => (
        <Row key={i}>
          <Column style={{ paddingTop: i > 0 ? gap : undefined }}>{child}</Column>
        </Row>
      ))}
    </Section>
  );
}

/** A recipe's flex or grid gap (`gap-1`, `gap-(--card-spacing)`), in px, for Stack. */
function useGap(classes: string, own?: Vars): string | undefined {
  const gap = /(?:^|\s)gap-(?:y-)?(\S+)/.exec(classes);
  // A component's gap may read a variable it sets itself (a card's --card-spacing), which isn't in the context yet.
  const vars = { ...use(VarsContext), ...own };
  return gap ? useStyles().resolve(`pt-${gap[1]}`, { vars }).style.paddingTop : undefined;
}

/** A table cell across the column. Classic Outlook ignores margin and padding on a table, so the style goes on the
 * cell, and its margins become padding on a cell around it. */
function Block({
  style,
  className,
  align,
  children,
}: {
  style: React.CSSProperties;
  className?: string;
  align?: "left" | "center";
  children: React.ReactNode;
}) {
  const { marginTop, marginBottom, ...cell } = style;
  const inner = (
    <Section style={{ width: "100%", borderCollapse: "separate" }}>
      <Row>
        <Column className={className} align={align} style={cell}>
          {children}
        </Column>
      </Row>
    </Section>
  );
  if (marginTop === undefined && marginBottom === undefined) return inner;
  return (
    <Section style={{ width: "100%" }}>
      <Row>
        <Column style={{ paddingTop: marginTop, paddingBottom: marginBottom }}>{inner}</Column>
      </Row>
    </Section>
  );
}

/** The props every block takes: `className` adds classes (spacing, mostly), resolved the same way. */
interface BlockProps {
  className?: string;
}

/** The width of the column an email's content sits in: what every client shows without scaling. */
export const emailWidth = 600;

export interface EmailDocumentProps {
  tokens: EmailTokens;
  /** The text a client shows beside the subject in the inbox. */
  preview?: string;
  /** The title of the document: a client shows it when the email is opened in a browser. */
  title?: string;
  lang?: string;
  dir?: "ltr" | "rtl";
  children: React.ReactNode;
}

/**
 * The document every email renders in: lang and dir, light and dark colour schemes, the theme's fonts and dark-mode
 * CSS in <head>, then a 600 px column centred on the theme's background.
 */
export function EmailDocument({ tokens, preview, title, lang = "en", dir = "ltr", children }: EmailDocumentProps) {
  const styles = use(createEmailStyles(tokens));
  const body = styles.resolve(emailClasses.body);
  return (
    <StylesContext value={styles}>
      <Html lang={lang} dir={dir}>
        <Head>
          <meta name="color-scheme" content="light dark" />
          <meta name="supported-color-schemes" content="light dark" />
          <meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no" />
          {title && <title>{title}</title>}
          <style>{headCss(styles)}</style>
          <style>{outlookDarkCss(styles)}</style>
        </Head>
        <body className={body.className} style={{ ...body.style, margin: 0, padding: 0 }}>
          {preview && <Preview useTitleTag={false}>{preview}</Preview>}
          {/* Gmail drops <body>'s styles: the table around everything carries them again. */}
          <Section className={body.className} style={{ ...body.style, width: "100%" }}>
            {/* Classic Outlook ignores max-width and takes the width attribute. */}
            <Container width={emailWidth} style={{ maxWidth: emailWidth, width: "100%", margin: "0 auto" }}>
              {children}
            </Container>
          </Section>
        </body>
      </Html>
    </StylesContext>
  );
}

/** A block of the column, padded at the sides: `className="px-6 py-8"`. */
export function EmailSection({ className, children }: BlockProps & { children: React.ReactNode }) {
  const r = useResolved("", className);
  return (
    <Block className={r.className} style={r.style}>
      {children}
    </Block>
  );
}

export interface HeadingProps extends BlockProps {
  /** Text's scale: `title` for the email's one h1, `headline` below it. */
  variant?: Extract<TextVariant, "title" | "headline">;
  as?: "h1" | "h2" | "h3";
  tone?: TextTone;
  children: React.ReactNode;
}

export function Heading({ variant = "title", as = variant === "title" ? "h1" : "h2", tone, className, children }: HeadingProps) {
  const r = useResolved(textVariants({ variant, tone }), className);
  const Tag = as;
  return (
    <Tag className={r.className} style={{ margin: 0, ...r.style }}>
      {children}
    </Tag>
  );
}

export interface TextProps extends BlockProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Left out of the plain-text part: a line about the HTML, such as the link to paste if the button fails. */
  htmlOnly?: boolean;
  children: React.ReactNode;
}

/** A paragraph: `body` is 16 px in email (tokens.ts, emailTypeScale). */
export function Text({ variant = "body", tone, htmlOnly, className, children }: TextProps) {
  const r = useResolved(textVariants({ variant, tone }), className);
  return (
    <p className={r.className} style={{ margin: 0, ...r.style }} data-skip-in-text={htmlOnly || undefined}>
      {children}
    </p>
  );
}

export function Link({ href, className, children }: BlockProps & { href: string; children: React.ReactNode }) {
  const r = useResolved(linkVariants(), className);
  return (
    <a href={href} className={r.className} style={r.style}>
      {children}
    </a>
  );
}

/** A hairline across the column: a 1 px table cell, which every client draws at 1 px. */
export function Divider({ className }: BlockProps) {
  const r = useResolved(separatorVariants(), className);
  const { backgroundColor, height, width: _, ...outer } = r.style;
  return (
    <Block style={outer}>
      <Block
        className={r.className}
        style={{ backgroundColor, height, lineHeight: height, fontSize: height, msoLineHeightRule: "exactly" } as React.CSSProperties}
      >
        <span data-skip-in-text>&nbsp;</span>
      </Block>
    </Block>
  );
}

export interface CalloutProps extends BlockProps {
  variant?: "info" | "caution" | "destructive";
  /** What the callout is about, in words: its colour alone doesn't say it. */
  title: string;
  children?: React.ReactNode;
}

/** Alert's box, as a table cell: a title, then its description. */
export function Callout({ variant = "info", title, className, children }: CalloutProps) {
  const box = useResolved(alertVariants({ variant }), className);
  const head = useResolved(alertTitleVariants());
  const description = useResolved(alertDescriptionVariants());
  return (
    <Block className={box.className} style={box.style}>
      <p className={head.className} style={{ margin: 0, ...head.style }}>
        {title}
      </p>
      {children && (
        <p className={description.className} style={{ margin: 0, marginTop: 2, ...description.style }}>
          {children}
        </p>
      )}
    </Block>
  );
}

export interface ButtonProps extends BlockProps {
  href: string;
  /** The label: plain text, as classic Outlook draws it in VML. */
  children: string;
  variant?: "default" | "outline" | "secondary" | "destructive";
  size?: "default" | "lg";
  /** The width classic Outlook draws the button at, in px. Default: measured from the label. */
  width?: number;
}

/**
 * Button's variant and size as a link, with a VML rounded rectangle in its place for classic Outlook for Windows,
 * which draws neither padding nor rounded corners on a link. At least 44 px tall: --control on a touch screen.
 */
export function Button({ href, children: label, variant = "default", size = "default", width, className }: ButtonProps) {
  const { tokens } = useStyles();
  // A link takes the client's link blue, not the text colour around it, so the variants that inherit their colour on
  // the web (outline, ghost) start from the foreground they'd inherit there.
  const r = useResolved(`text-foreground ${buttonVariants({ variant, size })}`, className);
  const s = r.style;
  const height = px(s.height) ?? 44;
  const lineHeight = px(s.lineHeight) ?? 24;
  const fontSize = px(s.fontSize) ?? 16;
  const border = px(s.borderWidth) ?? 0;
  const padX = px(s.paddingRight) ?? 16;
  const padY = Math.max(0, (height - lineHeight - 2 * border) / 2);
  const vmlWidth = width ?? Math.ceil(label.length * fontSize * 0.6 + 2 * padX + 2 * border);
  const radius = px(s.borderRadius) ?? 0;
  const { height: _h, width: _w, marginTop: _t, marginBottom: _b, ...link } = s;
  const linkStyle = cssText({
    ...link,
    display: "inline-block",
    paddingTop: `${padY}px`,
    paddingBottom: `${padY}px`,
    textDecoration: "none",
    textAlign: "center",
    msoPaddingAlt: "0",
  });
  const borderColor = s.borderColor && s.borderColor !== "transparent" ? s.borderColor : undefined;
  const vml =
    `<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" ` +
    `href="${attr(href)}" style="height:${height}px;v-text-anchor:middle;width:${vmlWidth}px;" ` +
    `arcsize="${Math.round((radius / height) * 100)}%" ` +
    (borderColor ? `strokecolor="${borderColor}" strokeweight="${border}px" ` : `stroke="f" `) +
    (s.backgroundColor && s.backgroundColor !== "transparent" ? `fillcolor="${s.backgroundColor}">` : `filled="f">`) +
    `<w:anchorlock/>` +
    `<center style="${attr(cssText({ color: s.color, fontFamily: tokens.fontSans, fontSize: `${fontSize}px`, fontWeight: s.fontWeight }))}">${text(label)}</center>` +
    `</v:roundrect><![endif]-->`;
  const html =
    `<!--[if !mso]><!--><a href="${attr(href)}"${r.className ? ` class="${r.className}"` : ""} ` +
    `style="${attr(linkStyle)}">${text(label)}</a><!--<![endif]-->`;
  const { marginTop, marginBottom } = s;
  return (
    <Block style={{ marginTop, marginBottom }}>
      <div dangerouslySetInnerHTML={{ __html: vml + html }} />
    </Block>
  );
}

export interface LogoProps extends BlockProps {
  /** The image on the light theme, and on clients without dark mode. https, PNG or JPEG: no client draws SVG reliably. */
  src: string;
  /** The image in its place in dark mode. */
  darkSrc?: string;
  /** The size it shows at, in px: images at twice that stay sharp on high-density screens. */
  width: number;
  height: number;
  alt: string;
  href?: string;
  align?: "left" | "center";
}

/** An image of the brand's mark, swapped for its dark-mode version where a client shows dark mode. It narrows with
 * a phone's screen; classic Outlook takes the width and height attributes. */
export function Logo({ src, darkSrc, width, height, alt, href, align = "left", className }: LogoProps) {
  const r = useResolved("", className);
  const img = (url: string) => (
    <img
      src={url}
      width={width}
      height={height}
      alt={alt}
      style={{
        display: "block",
        width: "100%",
        maxWidth: width,
        height: "auto",
        margin: align === "center" ? "0 auto" : undefined,
        border: 0,
        textDecoration: "none",
      }}
    />
  );
  const both = (
    <>
      <div className={darkSrc ? lightOnly : undefined}>{img(src)}</div>
      {darkSrc && (
        // Hidden until dark mode shows it: Gmail keeps it hidden, and classic Outlook drops it (mso-hide).
        <div
          className={darkOnly}
          style={{ display: "none", maxHeight: 0, overflow: "hidden", msoHide: "all" } as React.CSSProperties}
        >
          {img(darkSrc)}
        </div>
      )}
    </>
  );
  return (
    <Block className={r.className} style={r.style} align={align}>
      {/* The plain-text part says the sender's name; the logo adds nothing to it. */}
      <div data-skip-in-text>{href ? <a href={href}>{both}</a> : both}</div>
    </Block>
  );
}

export interface ImageProps extends BlockProps {
  /** https, PNG or JPEG, at twice the size it shows at: no client draws SVG reliably, and Gmail blocks data: URIs. */
  src: string;
  /** The size it shows at, in px, at most the column's content width. It narrows with a phone's screen; classic
   * Outlook takes the width and height attributes. */
  width: number;
  height: number;
  /** What the image shows, read out in its place and shown while images are off. */
  alt: string;
  href?: string;
  align?: "left" | "center";
}

/** A content image: a picture, a chart or a screenshot in the body of an email. Left out of the plain-text part, as
 * an image says nothing there; its alt text says what it shows. */
export function Image({ src, width, height, alt, href, align = "left", className }: ImageProps) {
  const r = useResolved("", className);
  const img = (
    <img
      src={src}
      width={width}
      height={height}
      alt={alt}
      style={{
        display: "block",
        width: "100%",
        maxWidth: width,
        height: "auto",
        margin: align === "center" ? "0 auto" : undefined,
        border: 0,
        textDecoration: "none",
      }}
    />
  );
  return (
    <Block className={r.className} style={r.style} align={align}>
      <div data-skip-in-text>{href ? <a href={href}>{img}</a> : img}</div>
    </Block>
  );
}

/** What to type instead of following the link: an OTP. Large and spaced, so each character reads on its own. */
export function Code({ children, className }: BlockProps & { children: string }) {
  const r = useResolved(emailClasses.code, className);
  return (
    <Block className={r.className} style={r.style}>
      {children}
    </Block>
  );
}

/** The small print under a hairline: why the reader got the email, who sent it, the sender's postal address. */
export function Footer({ className, children }: BlockProps & { children: React.ReactNode }) {
  const r = useResolved(emailClasses.footer, className);
  return (
    <Block className={r.className} style={r.style}>
      <Divider className="mb-6" />
      {children}
    </Block>
  );
}

export interface BadgeProps {
  variant?: "default" | "secondary" | "destructive" | "outline" | "ghost" | "link";
  className?: string;
  children: React.ReactNode;
}

/** Badge's variant on a span, inline with the text around it: a status or a label beside a title. */
export function Badge({ variant = "default", className, children }: BadgeProps) {
  const r = useResolved(badgeVariants({ variant }), className);
  // A span flows with its line: a height or width would do nothing in most clients and something odd in some.
  const { height: _h, width: _w, ...style } = r.style;
  return (
    <span className={r.className} style={style}>
      {children}
    </span>
  );
}

export interface CardProps extends BlockProps {
  /** `sm` pads it 12 px instead of 16. */
  size?: "default" | "sm";
  children: React.ReactNode;
}

/** Card's box as a table cell, its parts one under another --card-spacing apart. */
export function Card({ size = "default", className, children }: CardProps) {
  const r = useResolved(cardVariants(), className, { size });
  const gap = useGap(cardVariants(), r.vars);
  return (
    <VarsContext value={r.vars}>
      <Block className={r.className} style={r.style}>
        <Stack gap={gap}>{children}</Stack>
      </Block>
    </VarsContext>
  );
}

/** The card's title and description, at the card's padding. */
export function CardHeader({ className, children }: BlockProps & { children: React.ReactNode }) {
  const r = useResolved(cardHeaderVariants(), className);
  return (
    <Block className={r.className} style={r.style}>
      <Stack gap={useGap(cardHeaderVariants())}>{children}</Stack>
    </Block>
  );
}

export interface CardTitleProps extends BlockProps {
  /** A heading when the card is one of a list the reader may jump between: a digest's items. */
  as?: "p" | "h2" | "h3";
  children: React.ReactNode;
}

export function CardTitle({ as: Tag = "p", className, children }: CardTitleProps) {
  const r = useResolved(cardTitleVariants(), className);
  return (
    <Tag className={r.className} style={{ margin: 0, ...r.style }}>
      {children}
    </Tag>
  );
}

export function CardDescription({ className, children }: BlockProps & { children: React.ReactNode }) {
  const r = useResolved(cardDescriptionVariants(), className);
  return (
    <p className={r.className} style={{ margin: 0, ...r.style }}>
      {children}
    </p>
  );
}

export function CardContent({ className, children }: BlockProps & { children: React.ReactNode }) {
  const r = useResolved(cardContentVariants(), className);
  return (
    <Block className={r.className} style={r.style}>
      {children}
    </Block>
  );
}

export interface KeyValueRow {
  label: React.ReactNode;
  value: React.ReactNode;
  /** A line under the label, in its small print: a line item's period or quantity. */
  detail?: React.ReactNode;
  /** The row that sums up the rest, a receipt's total: in Text's `callout` weight, the label in the text colour. */
  strong?: boolean;
}

export interface KeyValueProps extends BlockProps {
  rows: readonly KeyValueRow[];
  /** `right` lines the values up at the right edge, as amounts are; `left` starts them in a column of their own. */
  align?: "left" | "right";
}

/**
 * Labelled values, one pair to a row: a receipt's lines and totals, or the when and where of a sign-in. Text's
 * recipe, the label muted. The plain-text part puts each pair on a line, the label first.
 */
export function KeyValue({ rows, align = "left", className }: KeyValueProps) {
  const styles = useStyles();
  const vars = use(VarsContext);
  const r = useResolved("", className);
  const row = styles.resolve("pt-2", { vars }).style.paddingTop;
  const gutter = styles.resolve("pl-4", { vars }).style.paddingLeft;
  return (
    <Block className={r.className} style={r.style}>
      {/* One table, a row per pair (React Email's Row is a table of its own), marked for React Email's plain text,
          which sets a dataTable out in columns. */}
      <table
        role="presentation"
        width="100%"
        border={0}
        cellPadding={0}
        cellSpacing={0}
        style={{ width: "100%" }}
        data-text-format="dataTable"
      >
        <tbody>
          {rows.map(({ label, value, detail, strong }, i) => {
            const l = styles.resolve(textVariants({ variant: strong ? "callout" : "body", tone: strong ? "default" : "muted" }), { vars });
            const v = styles.resolve(textVariants({ variant: strong ? "callout" : "body" }), { vars });
            const d = styles.resolve(textVariants({ variant: "footnote", tone: "muted" }), { vars });
            const top = i > 0 ? row : undefined;
            return (
              <tr key={i}>
                <td
                  className={l.className}
                  style={{ ...l.style, paddingTop: top, verticalAlign: "top", width: align === "left" ? "40%" : undefined }}
                >
                  {label}
                  {detail && (
                    <>
                      <br />
                      <span className={d.className} style={d.style}>
                        {detail}
                      </span>
                    </>
                  )}
                </td>
                <td
                  align={align}
                  className={v.className}
                  style={{
                    ...v.style,
                    paddingTop: top,
                    paddingLeft: gutter,
                    verticalAlign: "top",
                    textAlign: align,
                    whiteSpace: align === "right" ? "nowrap" : undefined,
                  }}
                >
                  {value}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Block>
  );
}

function px(value: string | undefined): number | undefined {
  const m = value && /^(-?\d*\.?\d+)px$/.exec(value);
  return m ? Number(m[1]) : undefined;
}

function attr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function text(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
