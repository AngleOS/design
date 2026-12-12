import { BookOpen, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../components/collapsible.js";
import { Haptic } from "../components/haptic.js";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";

// The sources a reply used, folded under how many there were and open to a list of them.

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function Sources({ defaultOpen, children }: { defaultOpen?: boolean; children: ReactNode }) {
  return (
    <Collapsible defaultOpen={defaultOpen} className="not-prose text-sm text-muted-foreground">
      {children}
    </Collapsible>
  );
}

export function SourcesTrigger({ count }: { count: number }) {
  return (
    <CollapsibleTrigger
      className={cn(
        pressRow,
        "group/trigger relative flex items-center gap-1.5 rounded-md transition-colors duration-150 ease-out outline-none hover:text-foreground press:text-foreground press:opacity-70 focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11",
      )}
    >
      <BookOpen aria-hidden className="size-4" />
      <span>Used {plural(count, "source")}</span>
      <ChevronRight
        aria-hidden
        className="size-4 transition-transform duration-150 ease-out group-data-[state=open]/trigger:rotate-90"
      />
      <Haptic kind="row" />
    </CollapsibleTrigger>
  );
}

export function SourcesContent({ children }: { children: ReactNode }) {
  return (
    <CollapsibleContent asChild>
      <ol aria-label="Sources" className="mt-2 space-y-1 border-l-2 pl-3">
        {children}
      </ol>
    </CollapsibleContent>
  );
}

// A source's link, which names it by its title and says where it is: the site of a web page, the place in a file. A
// file to download opens in place; a web page opens in a new tab.
export function Source({
  href,
  title,
  detail,
  download,
}: {
  href: string;
  title: string;
  detail?: string;
  download?: string;
}) {
  const external = download === undefined && { target: "_blank", rel: "noopener noreferrer nofollow" };
  return (
    <li className="truncate">
      <a href={href} download={download} {...external} className="hover:underline">
        <span className="text-foreground">{title}</span> {detail && <span className="ml-1 text-xs">{detail}</span>}
      </a>
    </li>
  );
}
