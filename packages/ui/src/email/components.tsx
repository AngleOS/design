// Email components: thin wrappers that render a recipe's classes (src/recipes) as the markup mail clients read,
// tables and inline styles, so a change to a web component's variant reaches email with no change here.
import type * as React from "react";
import { createContext, use } from "react";
import { Column, Container, Head, Html, Preview, Row, Section } from "react-email";
import { alertDescriptionVariants, alertTitleVariants, alertVariants } from "../recipes/alert.js";
import { buttonVariants } from "../recipes/button.js";
import { linkVariants } from "../recipes/link.js";
import { separatorVariants } from "../recipes/separator.js";
import { textVariants } from "../recipes/text.js";
import type { TextTone, TextVariant } from "../layout-props.js";
import { emailClasses } from "./classes.js";
import { cssText, darkOnly, headCss, lightOnly, outlookDarkCss } from "./dark.js";
import { createEmailStyles, type EmailStyles, type Resolved } from "./styles.js";
import type { EmailTokens } from "./tokens.js";

const StylesContext = createContext<EmailStyles | null>(null);

function useStyles(): EmailStyles {
  const styles = use(StylesContext);
  if (!styles) throw new Error("@angleos/ui/email: render email components inside <EmailDocument>");
  return styles;
}

function useResolved(classes: string, className?: string): Resolved {
  return useStyles().resolve(className ? `${classes} ${className}` : classes);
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
  const r = useResolved(buttonVariants({ variant, size }), className);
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
