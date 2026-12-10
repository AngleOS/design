// The classes email components add around the recipes: the layout an email needs and the web components get from
// flex, grid and the page. createEmailStyles resolves these and every recipe's classes up front, so the dark-mode
// CSS in <head> covers every colour a component can show.

export const emailClasses = {
  /** <body> and the table around everything: styles.css's base layer gives the web's <body> the same. */
  body: "bg-background text-foreground font-sans text-sm",
  /** The OTP or other code to type: large, spaced and monospace, on a muted plate. */
  code: "rounded-lg bg-muted px-4 py-3 text-center font-mono text-3xl font-semibold tracking-[0.25em] text-foreground",
  footer: "text-muted-foreground",
} as const;
