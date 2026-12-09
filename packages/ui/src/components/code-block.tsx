"use client";

import { ChevronDown, WrapText } from "lucide-react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "./button.js";
import { CopyButton } from "./copy-button.js";
import type { Token } from "../lib/highlight.js";
import { cn } from "../lib/utils.js";

type Highlighted = { source: string; language: string; lines: Token[][] };

export type DiffSign = "-" | "+";

// Blocks up to this many characters are highlighted. Shiki tokenises on the main thread at a few ms per KB, so a
// bigger one (a lockfile in a file viewer, a long command's output) would freeze the page for seconds.
const maxHighlighted = 100_000;

// Blocks this long number their lines, so a reply can point at one and a reader can keep their place.
const numberedFrom = 10;

// Blocks this long fold when the caller asks: a long print, traceback or diff would otherwise fill a reply, or, in a
// box that scrolls on its own, trap a phone reader's scroll inside it (angle-ai#1144).
const foldFrom = 13;

// CodeBlock shows code under a header naming it, with a copy button and any actions the caller adds. The code shows
// as plain text at once and takes its colours when the highlighter (loaded on first use) has tokenised it; while the
// code grows (a streaming reply) the part tokenised last stays coloured and the new tail plain until it catches up.
// wrap is where the wrap toggle starts. fold folds a long block to its first lines under a button that shows all of
// them, and caps a short one whose long lines wrap tall. signs, one per line, show the code as a diff in its own
// language: each line marked removed or added.
export function CodeBlock({
  code,
  language = "",
  title,
  actions,
  wrap = false,
  fold = false,
  signs,
  className,
}: {
  code: string;
  language?: string;
  title?: string;
  actions?: ReactNode;
  wrap?: boolean;
  fold?: boolean;
  signs?: readonly DiffSign[];
  className?: string;
}) {
  const [wrapped, setWrapped] = useState(wrap);
  const [unfolded, setUnfolded] = useState(false);
  const highlighted = useHighlighted(code, code.length <= maxHighlighted ? language : "", signs);
  const shown = language === "ansi" ? withoutEscapes : (text: string) => text;
  const tail = shown(highlighted ? code.slice(highlighted.source.length) : code);
  const label = title ?? language;
  const lines = lineCount(code);
  const numbered = !signs && lines >= numberedFrom;
  const foldable = fold && lines >= foldFrom;
  const folded = foldable && !unfolded;

  return (
    // Code reads left to right even inside a right-to-left reply.
    <div
      dir="ltr"
      className={cn(
        "not-prose flex min-w-0 flex-col overflow-clip rounded-2xl border bg-muted text-foreground text-sm",
        fold && !foldable && "max-h-80",
        className,
      )}
    >
      <div
        data-code-header
        className="flex shrink-0 items-center gap-1 py-1 pr-1 pl-3 text-muted-foreground text-xs sm:pl-4"
      >
        <span className="mr-auto min-w-0 truncate" title={label || undefined}>
          {label}
        </span>
        {actions}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Wrap lines"
          aria-pressed={wrapped}
          title="Wrap lines"
          onClick={() => setWrapped(!wrapped)}
          className="text-muted-foreground hover:bg-background/60 aria-pressed:bg-background/60 aria-pressed:text-foreground"
        >
          <WrapText />
        </Button>
        <CopyButton
          variant="labelled"
          buttonVariant="ghost"
          size="xs"
          label="Copy"
          text={() => (signs ? withSigns(code, signs) : shown(code))}
          className="text-muted-foreground hover:bg-background/60"
        />
      </div>
      {/* Focusable so a keyboard can scroll a block wider or taller than its box. */}
      <pre
        tabIndex={0}
        className={cn(
          "min-h-0 flex-1 overflow-x-auto overscroll-x-contain px-3 pb-4 font-mono text-xs leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5",
          folded
            ? "max-h-60 overflow-y-hidden"
            : fold || className?.includes("max-h-")
              ? "overflow-y-auto overscroll-contain"
              : "overflow-y-hidden",
          wrapped && "wrap-anywhere whitespace-pre-wrap",
        )}
      >
        <code
          data-language={language || undefined}
          data-line-numbers={numbered || undefined}
          style={numbered ? ({ "--gutter": `${String(lines).length}ch` } as CSSProperties) : undefined}
          className={cn(numbered && "[counter-reset:line]")}
        >
          {signs ? (
            <SignedLines rows={rowsOf(highlighted, tail)} signs={signs} />
          ) : numbered ? (
            <NumberedLines rows={rowsOf(highlighted, tail)} />
          ) : highlighted ? (
            <Tokens highlighted={highlighted} tail={tail} />
          ) : (
            tail
          )}
        </code>
      </pre>
      {foldable && (
        <div className="relative flex shrink-0 px-2 pb-1">
          {folded && (
            <div className="pointer-events-none absolute inset-x-0 bottom-full h-12 bg-gradient-to-t from-muted" />
          )}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-expanded={unfolded}
            onClick={() => setUnfolded(!unfolded)}
            className="text-muted-foreground hover:bg-background/60"
          >
            <ChevronDown aria-hidden className={cn(unfolded && "rotate-180")} />
            {unfolded ? "Show less" : `Show all ${lines} lines`}
          </Button>
        </div>
      )}
    </div>
  );
}

// Terminal output's colour and cursor codes (CSI sequences), which the highlighter turns into colours.
// biome-ignore lint/suspicious/noControlCharactersInRegex: ESC starts every one of them
const escapes = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;

function withoutEscapes(text: string): string {
  return text.replace(escapes, "");
}

function withSigns(code: string, signs: readonly DiffSign[]): string {
  return code
    .split("\n")
    .map((line, i) => `${signs[i] ?? " "} ${line}`)
    .join("\n");
}

function lineCount(code: string): number {
  let lines = 1;
  for (const c of code) if (c === "\n") lines++;
  return lines;
}

// Each line is a block whose ::before shows its number, so selecting and copying the code leaves the numbers out.
// A wrapped line hangs under its first line's text, clear of the numbers.
function NumberedLines({ rows }: { rows: ReactNode[] }) {
  return rows.map((row, i) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: lines have no identity but their place
      key={i}
      className="block pl-[calc(var(--gutter)+2ch)] -indent-[calc(var(--gutter)+2ch)] [counter-increment:line] before:mr-[2ch] before:inline-block before:w-(--gutter) before:indent-0 before:text-right before:text-muted-foreground before:content-[counter(line)]"
    >
      {row}
      {i < rows.length - 1 && "\n"}
    </span>
  ));
}

// Each line shows its sign in a ::before, as numbered lines do their numbers, with a bar of its colour at the block's
// edge. A green or red tint behind the line, as GitHub draws, would take its code's colours under AA in some themes
// (dark ones that sit just above 4.5:1 on --muted); the bar and sign colours are a theme's, AA on --muted.
function SignedLines({ rows, signs }: { rows: ReactNode[]; signs: readonly DiffSign[] }) {
  return rows.map((row, i) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: lines have no identity but their place
      key={i}
      data-sign={signs[i]}
      className={cn(
        "-mx-3 block pr-3 pl-[calc(0.75rem+2ch)] -indent-[2ch] sm:-mx-5 sm:pr-5 sm:pl-[calc(1.25rem+2ch)] before:inline-block before:w-[2ch] before:indent-0 before:content-[attr(data-sign)]",
        signs[i] === "+" && "shadow-[inset_2px_0_var(--code-green)] before:text-(--code-green)",
        signs[i] === "-" && "shadow-[inset_2px_0_var(--destructive)] before:text-destructive",
      )}
    >
      {row}
      {i < rows.length - 1 && "\n"}
    </span>
  ));
}

// The block's lines: the tokenised ones coloured, then the plain tail that came after them.
function rowsOf(highlighted: Highlighted | null, tail: string): ReactNode[] {
  if (!highlighted) return tail.split("\n");
  const [rest, ...more] = tail.split("\n");
  const rows: ReactNode[] = highlighted.lines.map((line) => <TokenSpans line={line} />);
  rows[Math.max(rows.length - 1, 0)] = (
    <>
      {rows.at(-1)}
      {rest}
    </>
  );
  return [...rows, ...more];
}

function TokenSpans({ line }: { line: Token[] }) {
  return line.map((token, j) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: tokens have no identity but their place
    <span key={j} style={token.style}>
      {token.content}
    </span>
  ));
}

function Tokens({ highlighted, tail }: { highlighted: Highlighted; tail: string }) {
  return (
    <>
      {highlighted.lines.map((line, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lines have no identity but their place
        <span key={i}>
          {i > 0 && "\n"}
          <TokenSpans line={line} />
        </span>
      ))}
      {tail}
    </>
  );
}

// The latest tokenisation that still matches the block: one in its language whose source is a prefix of the code.
// Changes made while one runs fold into a single run for the latest code, so a streaming block tokenises at its own
// pace instead of once per chunk.
function useHighlighted(
  code: string,
  language: string,
  signs: readonly DiffSign[] | undefined,
): Highlighted | null {
  const [highlighted, setHighlighted] = useState<Highlighted | null>(null);
  const latest = useRef({ code, language, signs });
  const running = useRef(false);
  latest.current = { code, language, signs };

  useEffect(() => {
    if (!language || running.current) return;
    running.current = true;
    tokeniseLatest(latest, setHighlighted)
      // A grammar chunk that fails to load (offline, a deploy replaced it) leaves the code plain, which still reads.
      .catch(() => {})
      .finally(() => {
        running.current = false;
      });
  }, [code, language]);

  const current = highlighted?.language === language && code.startsWith(highlighted.source);
  return current ? highlighted : null;
}

async function tokeniseLatest(
  latest: { current: { code: string; language: string; signs: readonly DiffSign[] | undefined } },
  setHighlighted: (highlighted: Highlighted) => void,
) {
  const { highlight } = await import("../lib/highlight.js");
  for (;;) {
    const { code, language, signs } = latest.current;
    const runs = await Promise.all(runsOf(code, signs).map((run) => highlight(run, language)));
    const lines = runs.every((run) => run !== null) ? runs.flat() : null;
    if (lines) setHighlighted({ source: code, language, lines });
    if (latest.current.code === code && latest.current.language === language) return;
  }
}

// A diff's runs of removed and added lines, tokenised apart so a string or comment the removed lines leave open
// doesn't colour the added ones.
function runsOf(code: string, signs: readonly DiffSign[] | undefined): string[] {
  if (!signs) return [code];
  const runs: string[][] = [];
  code.split("\n").forEach((line, i) => {
    const run = runs.at(-1);
    if (run && signs[i] === signs[i - 1]) run.push(line);
    else runs.push([line]);
  });
  return runs.map((run) => run.join("\n"));
}
