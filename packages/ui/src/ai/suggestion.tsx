import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Button } from "../components/button.js";
import { cn } from "../lib/utils.js";

// Prompts to start a conversation from. One row of chips that scrolls sideways on phones, where it sits above the
// composer in thumb reach, and cards in two columns from sm.

// On a phone the row runs to the screen's edges through the page's 16 px gutters, and fades out at its end to say it
// scrolls; a page with other gutters sets its own margins through className.
export function Suggestions({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <ul
      aria-label={label}
      className={cn(
        "no-scrollbar -mx-4 flex gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain pr-8 pl-4 [mask-image:linear-gradient(to_right,currentColor_calc(100%-2rem),transparent)] sm:mx-0 sm:mt-3 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:[mask-image:none]",
        className,
      )}
    >
      {children}
    </ul>
  );
}

type Target =
  | { onClick: (suggestion: string) => void; href?: never; asChild?: never; children?: never }
  | { href: string; onClick?: never; asChild?: never; children?: never }
  | { asChild: true; children: ReactElement<{ children?: ReactNode }>; onClick?: never; href?: never };

// A chip that turns on a mode shows the mode's icon, and its name says the mode: "Deep research: …". The prefix is
// sr-only rather than an aria-label, so the name keeps the visible text axe checks it against. An icon alone says
// where a chip comes from, as a project's. A chip with href is a link to another page, such as a chat to continue;
// asChild renders the chip as its child, such as a router's link, with the chip's text inside it.
export function Suggestion({
  suggestion,
  mode,
  icon = mode?.icon,
  ...target
}: {
  suggestion: string;
  mode?: { name: string; icon: ReactNode };
  icon?: ReactNode;
} & Target) {
  const content = (
    <>
      <span>
        {mode && (
          <>
            <span className="sr-only">{mode.name}:</span>{" "}
          </>
        )}
        {suggestion}
      </span>
      {icon && <span className="shrink-0 max-sm:order-first">{icon}</span>}
    </>
  );
  const className =
    "h-auto min-h-11 rounded-full px-4 py-2 font-normal text-muted-foreground sm:h-full sm:w-full sm:justify-between sm:gap-3 sm:rounded-2xl sm:py-3 sm:text-left sm:whitespace-normal";
  let chip: ReactNode;
  if (target.asChild && isValidElement(target.children)) {
    chip = (
      <Button asChild variant="outline" className={className}>
        {cloneElement(target.children, undefined, content)}
      </Button>
    );
  } else if (target.href !== undefined) {
    chip = (
      <Button asChild variant="outline" className={className}>
        <a href={target.href}>{content}</a>
      </Button>
    );
  } else {
    const { onClick } = target;
    chip = (
      <Button type="button" variant="outline" className={className} onClick={() => onClick?.(suggestion)}>
        {content}
      </Button>
    );
  }
  return <li className="shrink-0">{chip}</li>;
}
