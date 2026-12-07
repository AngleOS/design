import type * as React from "react";

/**
 * Shared editorial layout primitives for Storybook Foundations pages. Styled strictly through `@angleos/ui` semantic
 * tokens so every guideline page adapts cleanly across Neutral, brand, and demo themes in light and dark schemes.
 */

export function DocPage({
  eyebrow = "Foundations",
  title,
  summary,
  children,
}: {
  eyebrow?: string;
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <article className="mx-auto flex max-w-4xl flex-col gap-10 px-6 py-10">
        <header className="flex flex-col gap-3 border-b border-border pb-6">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{eyebrow}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">{summary}</p>
        </header>
        {children}
      </article>
    </main>
  );
}

export function DocSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {description ? <p className="text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function RuleCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 text-card-foreground">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="text-sm leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}

export function DoDont({
  doTitle = "Do",
  dontTitle = "Don't",
  doContent,
  dontContent,
}: {
  doTitle?: string;
  dontTitle?: string;
  doContent: React.ReactNode;
  dontContent: React.ReactNode;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 text-card-foreground">
        <p className="text-xs font-semibold tracking-wider text-foreground uppercase">{doTitle}</p>
        <div className="text-sm leading-relaxed text-muted-foreground">{doContent}</div>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-foreground">
        <p className="text-xs font-semibold tracking-wider text-destructive uppercase">{dontTitle}</p>
        <div className="text-sm leading-relaxed text-foreground">{dontContent}</div>
      </div>
    </div>
  );
}

export function CodeSnippet({ label, code }: { label?: string; code: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-muted">
      {label ? (
        <div className="border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground">{label}</div>
      ) : null}
      <pre
        tabIndex={0}
        className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function DataTable({
  headers,
  rows,
}: {
  headers: readonly string[];
  rows: readonly (readonly React.ReactNode[])[];
}) {
  return (
    <div
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <table className="w-full border-collapse text-left text-sm">
        <thead className="border-b border-border bg-muted text-foreground">
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col" className="px-4 py-2.5 text-xs font-semibold tracking-wide uppercase">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card text-card-foreground">
          {rows.map((cells, rowIdx) => (
            <tr key={rowIdx}>
              {cells.map((cell, cellIdx) => (
                <td key={cellIdx} className="px-4 py-2.5 align-top leading-relaxed">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
