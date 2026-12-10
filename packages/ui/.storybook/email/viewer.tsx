// What the Email/* stories show: an email's HTML in a sandboxed iframe, at 600 or 375 px, light or dark, and for a
// template its subject and preview text, its plain-text part and its raw HTML.
import { useEffect, useRef, useState } from "react";
import { emailKit, type RenderedTemplate } from "virtual:email-kit";
import { Alert, AlertDescription, AlertTitle } from "../../src/components/alert.js";
import { CopyButton } from "../../src/components/copy-button.js";
import { SegmentedControl } from "../../src/components/segmented-control.js";
import { emailWidth } from "../../src/email/components.js";
import { cn } from "../../src/lib/utils.js";

export type EmailScheme = "light" | "dark";
export type EmailView = "email" | "text" | "html";
/** A desktop client's column, and a phone's screen. */
export const widths = { desktop: emailWidth, phone: 375 } as const;
export type EmailWidth = keyof typeof widths;

/**
 * The HTML as a client in light or dark mode shows it: the email's dark-mode rules (dark.ts) sit in
 * `@media (prefers-color-scheme: dark)`, which here always or never applies, whatever the viewer's own setting. Links
 * open in a new tab. Nothing else changes: the raw HTML is what renderEmail() sent.
 */
export function inScheme(html: string, scheme: EmailScheme): string {
  const media = html.replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/g, scheme === "dark" ? "all" : "not all");
  return media.replace(/<head>/i, '<head><base target="_blank">');
}

/** The email in an iframe as tall as its content, sandboxed: no script runs, and links open outside it. */
export function EmailFrame({
  html,
  scheme,
  width,
  title,
}: {
  html: string;
  scheme: EmailScheme;
  width: EmailWidth;
  title: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(480);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let observer: ResizeObserver | undefined;
    let raf = 0;
    const measure = () => {
      const body = el.contentDocument?.body;
      if (!body) return;
      // The frame grows to fit, so it never scrolls down; a scrollbar coming and going would only resize the body again.
      // Sideways it scrolls, when it's narrower than the email (a 600 px email in a docs page on a phone).
      body.parentElement!.style.overflowY = "hidden";
      // The body's own height: the document's is at least the frame's, so it would never shrink.
      const fit = () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => setHeight(Math.ceil(body.getBoundingClientRect().height)));
      };
      fit();
      observer?.disconnect();
      observer = new ResizeObserver(fit);
      observer.observe(body);
    };
    el.addEventListener("load", measure);
    measure();
    return () => {
      el.removeEventListener("load", measure);
      observer?.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [html, scheme]);
  return (
    <iframe
      ref={frame}
      title={title}
      // allow-same-origin lets this page measure the email's height; without allow-scripts nothing in it runs.
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={inScheme(html, scheme)}
      data-scheme={scheme}
      style={{ width: widths[width], height, colorScheme: scheme }}
      className="block max-w-full shrink-0 border border-border bg-background"
    />
  );
}

export function findTemplate(name: string): RenderedTemplate {
  const template = emailKit.templates.find((t) => t.name === name);
  if (!template) throw new Error(`Email/Templates: @angleos/email has no template "${name}"`);
  return template;
}

const views = [
  { value: "email", label: "Email" },
  { value: "text", label: "Plain text" },
  { value: "html", label: "HTML" },
] as const;
const schemes = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;
const widthSegments = [
  { value: "desktop", label: `${widths.desktop} px` },
  { value: "phone", label: `${widths.phone} px` },
] as const;

export interface TemplateViewerProps {
  /** The template's key in @angleos/email's `templates`. */
  template: string;
  view: EmailView;
  scheme: EmailScheme;
  width: EmailWidth;
  onChange?: (next: Partial<Pick<TemplateViewerProps, "view" | "scheme" | "width">>) => void;
}

/** A template as sent: the inbox's subject and preview text, a failed check if there is one, and the email. */
export function TemplateViewer({ template: name, view, scheme, width, onChange }: TemplateViewerProps) {
  const template = findTemplate(name);
  return (
    <div className="flex flex-col gap-6 p-6">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Subject</dt>
        <dd className="font-medium">{template.subject}</dd>
        <dt className="text-muted-foreground">Preview text</dt>
        <dd>{template.preheader}</dd>
      </dl>
      <FailedChecks template={template} />
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl label="Part" value={view} segments={views} onValueChange={(v) => onChange?.({ view: v })} />
        {view === "email" && (
          <>
            <SegmentedControl
              label="Colour scheme"
              value={scheme}
              segments={schemes}
              onValueChange={(v) => onChange?.({ scheme: v })}
            />
            <SegmentedControl
              label="Width"
              value={width}
              segments={widthSegments}
              onValueChange={(v) => onChange?.({ width: v })}
            />
          </>
        )}
        <CopyButton variant="labelled" buttonVariant="outline" label="Copy HTML" text={template.html} />
      </div>
      {view === "email" && <EmailFrame html={template.html} scheme={scheme} width={width} title={template.subject} />}
      {view === "text" && (
        <pre
          tabIndex={0}
          aria-label="Plain-text part"
          className="max-w-[80ch] rounded-lg border border-border bg-card p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap text-card-foreground"
        >
          {template.text}
        </pre>
      )}
      {view === "html" && (
        <pre
          tabIndex={0}
          aria-label="HTML part"
          className="max-h-[70vh] overflow-auto rounded-lg border border-border bg-card p-4 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-card-foreground"
        >
          {template.html}
        </pre>
      )}
    </div>
  );
}

function FailedChecks({ template }: { template: RenderedTemplate }) {
  if (template.checks.ok) return null;
  const n = template.checks.problems.length;
  return (
    <Alert variant="destructive" className="max-w-3xl">
      <AlertTitle>{n === 1 ? "This email fails a check" : `This email fails ${n} checks`}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-5">
          {template.checks.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

const kb = (bytes: number) => `${(bytes / 1000).toFixed(1)} KB`;

/** The template's docs: checkEmail()'s report, the one CI's email job runs, with what each client shows in place of a
 * feature it lacks. */
export function ChecksReport({ template: name }: { template: string }) {
  const { checks } = findTemplate(name);
  const degraded = checks.degraded.map((line) => {
    const at = line.lastIndexOf(": ");
    const feature = line.slice(0, at);
    return { feature, clients: line.slice(at + 2), fallback: emailKit.allowed[feature] };
  });
  return (
    <section className="sb-unstyled flex flex-col gap-4 font-sans text-foreground">
      <h2 className="text-xl font-semibold">Checks</h2>
      <p className={cn("text-sm", !checks.ok && "text-destructive")}>
        {checks.ok
          ? `Passes @angleos/email's checks. The HTML is ${kb(checks.bytes)} of the ${kb(emailKit.maxBytes)} allowed; Gmail clips at 102 KB.`
          : `Fails ${checks.problems.length} of @angleos/email's checks, and CI's email job with them. The HTML is ${kb(checks.bytes)} of the ${kb(emailKit.maxBytes)} allowed.`}
      </p>
      {!checks.ok && (
        <ul className="list-disc pl-5 text-sm text-destructive">
          {checks.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {degraded.length > 0 && (
        <>
          <h3 className="text-base font-semibold">What some clients show instead</h3>
          <div tabIndex={0} className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-border bg-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">Feature</th>
                  <th scope="col" className="px-3 py-2">Clients without it</th>
                  <th scope="col" className="px-3 py-2">What they show</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {degraded.map((d) => (
                  <tr key={d.feature}>
                    <td className="px-3 py-2 align-top">{d.feature}</td>
                    <td className="px-3 py-2 align-top text-muted-foreground">{d.clients}</td>
                    <td className="px-3 py-2 align-top">{d.fallback}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
