"use client";

import { type ComponentProps, isValidElement, type ReactNode } from "react";
import {
  type Components,
  defaultComponents,
  defaultRehypePlugins,
  defaultRemarkPlugins,
  Streamdown,
  type StreamdownProps,
} from "streamdown";
import { CodeBlock } from "../components/code-block.js";
import { cn } from "../lib/utils.js";

type WithNode<T extends keyof React.JSX.IntrinsicElements> = ComponentProps<T> & { node?: unknown };

// Streamdown styles each element with its own Tailwind classes, which would beat the reply's type. Every element it
// styles renders bare instead, and its own wrappers' classes take a Tailwind prefix no one configures, so no rule
// matches them. These are module constants because Streamdown memoises each block on them.
const unstyledPrefix = "streamdown";
const bare: Components = {
  ...Object.fromEntries(Object.keys(defaultComponents).map((tag) => [tag, tag])),
  pre: FencedCode,
  a: Link,
  img: ImageLink,
};
const remarkDefaults = Object.values(defaultRemarkPlugins);
// Without rehype-raw, HTML in a reply shows as the text it is, so Promise<void> keeps its <void>.
const { raw: _, ...rehypeDefaults } = defaultRehypePlugins;
const rehypeSafe = Object.values(rehypeDefaults);

// A reply's type from the theme's tokens, without a typography plugin: the body's size and leading, a heading scale,
// lists, quotes, tables and inline code.
const replyType = cn(
  "min-w-0 text-base/7 text-foreground wrap-break-word",
  "[&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
  "[&_p]:my-3 [&_ul]:my-3 [&_ol]:my-3 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:ps-6 [&_ol]:ps-6 [&_li]:my-1",
  "[&_li>ul]:my-1 [&_li>ol]:my-1 [&_li::marker]:text-muted-foreground",
  "[&_h1]:mt-8 [&_h1]:mb-3 [&_h1]:font-semibold [&_h1]:text-2xl/8",
  "[&_h2]:mt-7 [&_h2]:mb-3 [&_h2]:font-semibold [&_h2]:text-xl/7",
  "[&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:font-semibold [&_h3]:text-lg/7",
  "[&_h4]:mt-5 [&_h4]:mb-2 [&_h4]:font-semibold",
  "[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  "[&_strong]:font-semibold [&_hr]:my-6 [&_hr]:border-border",
  "[&_blockquote]:my-4 [&_blockquote]:border-s-2 [&_blockquote]:border-border [&_blockquote]:ps-4 [&_blockquote]:text-muted-foreground",
  "[&_:not(pre)>code]:rounded-md [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-1.5 [&_:not(pre)>code]:py-0.5",
  "[&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.875em] [&_:not(pre)>code]:wrap-anywhere",
  "[&_table]:w-full [&_table]:border-collapse [&_table]:text-sm",
  "[&_th]:border-b [&_th]:border-border [&_th]:px-3 [&_th]:py-2 [&_th]:text-start [&_th]:font-semibold",
  "[&_td]:border-b [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top",
  "[&_li.task-list-item]:list-none [&_li.task-list-item>input]:-ms-5 [&_li.task-list-item>input]:me-2",
);

export type StreamingMarkdownProps = {
  /** The reply's Markdown, as much of it as has arrived. */
  children: string;
  /** Whether more is still coming: half-typed syntax (an open fence, **bold) is closed while it is, so it doesn't flicker. */
  streaming?: boolean;
  /** Elements to render your own way, merged over the defaults: a link that opens in the app, a citation chip. */
  components?: Components;
  /** Streamdown's plugins, such as `{ math }` from @streamdown/math (with KaTeX's stylesheet, which the app loads). */
  plugins?: StreamdownProps["plugins"];
  /** Remark plugins run after the defaults (GFM). */
  remarkPlugins?: StreamdownProps["remarkPlugins"];
  /** Rehype plugins run after the defaults, which sanitise the HTML and leave raw HTML as text. */
  rehypePlugins?: StreamdownProps["rehypePlugins"];
  className?: string;
};

/**
 * A model's reply in Markdown, typeset with the theme's tokens as it streams. Streamdown parses it block by block, so
 * only the block still growing is parsed again. Fenced code is a CodeBlock; links open in a new tab; an image shows
 * as a link to it, since loading a remote image would let a prompt-injected reply send the chat to any server in its
 * URL; raw HTML shows as text.
 */
export function StreamingMarkdown({
  children,
  streaming = false,
  components,
  plugins,
  remarkPlugins,
  rehypePlugins,
  className,
}: StreamingMarkdownProps) {
  return (
    <div data-slot="streaming-markdown" className={cn(replyType, className)}>
      <Streamdown
        prefix={unstyledPrefix}
        components={components ? { ...bare, ...components } : bare}
        plugins={plugins}
        remarkPlugins={remarkPlugins ? [...remarkDefaults, ...remarkPlugins] : remarkDefaults}
        rehypePlugins={rehypePlugins ? [...rehypeSafe, ...rehypePlugins] : rehypeSafe}
        parseIncompleteMarkdown={streaming}
      >
        {children}
      </Streamdown>
    </div>
  );
}

function Link({ node: _, children, ...props }: WithNode<"a">) {
  // Streamdown points a half-typed [text]( at a streamdown: placeholder until its URL is complete.
  if (props.href?.startsWith("streamdown:")) return children;
  return (
    <a {...props} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  );
}

function ImageLink({ src, alt }: WithNode<"img">) {
  if (typeof src !== "string" || !src) return <>{alt}</>;
  return <Link href={src}>{alt || src}</Link>;
}

function FencedCode({ node: _, children }: WithNode<"pre">) {
  const { language, code } = fenceOf(children);
  return <CodeBlock code={code.replace(/\n$/, "")} language={language} className="my-4" />;
}

function fenceOf(children: ReactNode): { language: string; code: string } {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) {
    return { language: "", code: "" };
  }
  const { className, children: text } = children.props;
  return {
    language: className?.match(/language-(\S+)/)?.[1] ?? "",
    code: typeof text === "string" ? text : "",
  };
}
