import type * as React from "react";
import { cn } from "../lib/utils.js";

// Semantic-token MDX typography components (Tailwind v4's preflight unstyles headings, lists and tables, so sites
// don't need @tailwindcss/typography to render crisp long-form posts and documentation).
export type MdxComponentMap = Record<string, React.ComponentType<any>>;

export const mdxComponents = {
  h1: ({ className, ...props }: React.ComponentPropsWithoutRef<"h1">) => (
    <h1 className={cn("mt-8 text-3xl font-semibold tracking-tight text-foreground first:mt-0", className)} {...props} />
  ),
  h2: ({ className, ...props }: React.ComponentPropsWithoutRef<"h2">) => (
    <h2 className={cn("mt-8 scroll-m-20 text-2xl font-semibold tracking-tight text-foreground first:mt-0", className)} {...props} />
  ),
  h3: ({ className, ...props }: React.ComponentPropsWithoutRef<"h3">) => (
    <h3 className={cn("mt-6 scroll-m-20 text-xl font-semibold tracking-tight text-foreground", className)} {...props} />
  ),
  h4: ({ className, ...props }: React.ComponentPropsWithoutRef<"h4">) => (
    <h4 className={cn("mt-4 scroll-m-20 text-base font-semibold tracking-tight text-foreground", className)} {...props} />
  ),
  p: ({ className, ...props }: React.ComponentPropsWithoutRef<"p">) => (
    <p className={cn("leading-7 text-foreground [&:not(:first-child)]:mt-4", className)} {...props} />
  ),
  a: ({ className, ...props }: React.ComponentPropsWithoutRef<"a">) => (
    <a
      className={cn(
        "font-medium text-foreground underline decoration-primary/70 underline-offset-4 transition-colors hover:decoration-primary",
        className,
      )}
      {...props}
    />
  ),
  ul: ({ className, ...props }: React.ComponentPropsWithoutRef<"ul">) => (
    <ul className={cn("my-4 ml-6 list-disc [&>li]:mt-2", className)} {...props} />
  ),
  ol: ({ className, ...props }: React.ComponentPropsWithoutRef<"ol">) => (
    <ol className={cn("my-4 ml-6 list-decimal [&>li]:mt-2", className)} {...props} />
  ),
  li: ({ className, ...props }: React.ComponentPropsWithoutRef<"li">) => (
    <li className={cn("leading-7 text-foreground", className)} {...props} />
  ),
  blockquote: ({ className, ...props }: React.ComponentPropsWithoutRef<"blockquote">) => (
    <blockquote
      className={cn("my-4 border-l-2 border-border pl-4 italic text-muted-foreground", className)}
      {...props}
    />
  ),
  hr: ({ className, ...props }: React.ComponentPropsWithoutRef<"hr">) => (
    <hr className={cn("my-8 border-border", className)} {...props} />
  ),
  pre: ({ className, ...props }: React.ComponentPropsWithoutRef<"pre">) => (
    <pre
      className={cn(
        "my-4 overflow-x-auto rounded-xl border border-border bg-muted p-4 font-mono text-sm leading-relaxed text-foreground",
        className,
      )}
      {...props}
    />
  ),
  code: ({ className, ...props }: React.ComponentPropsWithoutRef<"code">) => (
    <code
      className={cn(
        "font-mono text-sm text-foreground [:not(pre)>&]:rounded [:not(pre)>&]:bg-muted [:not(pre)>&]:px-1.5 [:not(pre)>&]:py-0.5",
        className,
      )}
      {...props}
    />
  ),
  table: ({ className, ...props }: React.ComponentPropsWithoutRef<"table">) => (
    <div className="my-6 w-full overflow-x-auto rounded-xl border border-border">
      <table className={cn("w-full border-collapse text-sm", className)} {...props} />
    </div>
  ),
  thead: ({ className, ...props }: React.ComponentPropsWithoutRef<"thead">) => (
    <thead className={cn("border-b border-border bg-muted/40", className)} {...props} />
  ),
  tr: ({ className, ...props }: React.ComponentPropsWithoutRef<"tr">) => (
    <tr className={cn("border-b border-border last:border-0", className)} {...props} />
  ),
  th: ({ className, ...props }: React.ComponentPropsWithoutRef<"th">) => (
    <th className={cn("px-3 py-2 text-left font-medium text-foreground", className)} {...props} />
  ),
  td: ({ className, ...props }: React.ComponentPropsWithoutRef<"td">) => (
    <td className={cn("px-3 py-2 text-left text-muted-foreground", className)} {...props} />
  ),
  img: ({ className, alt = "", ...props }: React.ComponentPropsWithoutRef<"img">) => (
    <img alt={alt} className={cn("my-4 h-auto max-w-full rounded-lg border border-border", className)} {...props} />
  ),
} satisfies MdxComponentMap;

/** Merge the library's default MDX typography components with app-specific components or overrides. */
export function createMdxComponents<T extends MdxComponentMap = Record<never, never>>(
  overrides?: T,
): Omit<typeof mdxComponents, keyof T> & T {
  return {
    ...mdxComponents,
    ...(overrides as T),
  };
}
