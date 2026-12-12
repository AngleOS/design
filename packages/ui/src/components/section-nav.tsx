"use client";

import { CheckIcon, ChevronsUpDown } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { pressRow } from "../lib/press.js";
import { cn } from "../lib/utils.js";
import { BottomSheet, BottomSheetRow } from "./bottom-sheet.js";
import { Button } from "./button.js";
import { Haptic } from "./haptic.js";
import { Page } from "./page.js";
import { PageHeader } from "./page-header.js";
import { GroupLabel } from "./section-header.js";
import { type SectionGroup, type SectionPage, useShell, useShellLink } from "./shell.js";

/** A link at the foot of an area's nav, to a page outside the area. */
export type NavFooterLink = { href: string; label: string };

/**
 * The page a path is on: its own URL, or one under it. The area's home, under which the other pages sit, is only its
 * own URL: a page the area doesn't list, a 404 under the area, isn't its home.
 */
export function currentPage<Page extends SectionPage>(path: string, groups: SectionGroup<Page>[]): Page | undefined {
  const pages = groups.flatMap((group) => group.pages);
  const exact = pages.find(({ href }) => href === path);
  if (exact) return exact;
  const holdsOthers = (href: string) => pages.some((other) => other.href.startsWith(`${href}/`));
  return pages.find(({ href }) => path.startsWith(`${href}/`) && !holdsOthers(href));
}

type AreaProps<Page extends SectionPage = SectionPage> = {
  area: string;
  groups: SectionGroup<Page>[];
  /** The pages the header can name, when the nav leaves some out of the viewer's. */
  titles?: SectionGroup<Page>[];
  /** The current path; the ShellProvider's by default. */
  path?: string;
};

/**
 * The h1 of an area with its own nav, such as Settings: the current page's label from the nav, under the area's name,
 * so the h1 matches the page's title. A URL the nav doesn't list gets the area's name.
 */
export function AreaHeader<Page extends SectionPage>({ area, groups, path }: Omit<AreaProps<Page>, "titles">) {
  const shell = useShell();
  const page = currentPage(path ?? shell.path ?? "", groups);
  return page ? <PageHeader area={area} title={page.label} /> : <PageHeader title={area} />;
}

/**
 * An area with its own nav, such as Settings: its header, then its nav beside the page. footer links out of the area
 * from under the nav, where it holds still while a page's content loads.
 */
export function SectionFrame<Page extends SectionPage>({
  area,
  groups,
  titles = groups,
  path,
  footer,
  children,
}: AreaProps<Page> & { footer?: NavFooterLink; children: ReactNode }) {
  return (
    <Page width="full" className="flex flex-1 flex-col gap-4">
      <AreaHeader area={area} groups={titles} path={path} />
      {/* Not a grid until the nav is a rail: a sticky grid item can't leave its row, so the phone's button wouldn't
      stick. */}
      <div className="flex flex-1 flex-col gap-4 sm:gap-6 @2xl/main:grid @2xl/main:grid-cols-[11rem_minmax(0,1fr)]">
        <SectionNav area={area} groups={groups} titles={titles} path={path} footer={footer} />
        {children}
      </div>
    </Page>
  );
}

/**
 * The area's pages in groups: a rail where the page column (@container/main) has room for it beside the page;
 * elsewhere (a phone, a tablet beside the docked sidebar) a single button and its sheet, so the pages never scroll
 * sideways. Both stay in view down a long page. The button names the page from titles, so one the nav leaves out
 * still reads as where it is.
 */
export function SectionNav<Page extends SectionPage>({
  area,
  groups,
  titles = groups,
  path: own,
  footer,
}: AreaProps<Page> & { footer?: NavFooterLink }) {
  const shell = useShell();
  const path = own ?? shell.path ?? "";
  const Link = useShellLink();
  const current = currentPage(path, groups)?.href;
  const named = currentPage(path, titles);
  const here = named && {
    group: titles.find((group) => group.pages.includes(named)) as SectionGroup<Page>,
    page: named,
  };
  return (
    <nav
      aria-label={area}
      // Sticks flush to the top edge, over the safe area's band and PageColumn's gutters, so scrolled content never
      // peeks through above the bar once AreaHeader scrolls out of view.
      className="sticky top-0 z-10 -mx-4 -my-2 bg-background px-4 pt-[calc(--spacing(2)+var(--safe-top)+var(--standalone-top))] pb-2 md:-mx-6 md:px-6 @2xl/main:-m-1 @2xl/main:top-[calc(--spacing(4)+var(--safe-top))] @2xl/main:max-h-[calc(100svh-2rem)] @2xl/main:self-start @2xl/main:overflow-y-auto @2xl/main:overscroll-contain @2xl/main:p-1"
    >
      <SectionMenu area={area} groups={groups} current={current} here={here} footer={footer} />
      <div className="hidden gap-4 @2xl/main:grid">
        {groups.map((group) => (
          <div key={group.title} className="grid gap-1">
            <GroupLabel className="px-3">{group.title}</GroupLabel>
            <ul className="grid gap-0.5">
              {group.pages.map((page) => (
                <li key={page.href}>
                  <RailLink page={page} current={page.href === current} />
                </li>
              ))}
            </ul>
          </div>
        ))}
        {footer && (
          <div className="border-t pt-2">
            <Link
              href={footer.href}
              className={cn(
                pressRow,
                "relative flex items-center rounded-md px-3 py-1.5 text-muted-foreground text-sm hover:bg-muted/50 hover:text-foreground press:bg-muted/50 press:text-foreground pointer-coarse:min-h-11 pointer-coarse:py-3",
              )}
            >
              {footer.label}
              <Haptic kind="row" />
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}

// A page's badge and its link's pending dot, from the ShellProvider.
function PageExtras({ page, pending = true }: { page: SectionPage; pending?: boolean }) {
  const { pageBadge: Badge, linkPending: Pending } = useShell();
  return (
    <>
      {Badge && <Badge page={page} className="shrink-0" />}
      {pending && Pending && <Pending />}
    </>
  );
}

function RailLink({ page, current }: { page: SectionPage; current: boolean }) {
  const Link = useShellLink();
  return (
    <Link
      href={page.href}
      aria-current={current ? "page" : undefined}
      className={cn(
        pressRow,
        "relative flex items-center gap-2 rounded-md px-3 py-1.5 text-sm pointer-coarse:py-3 has-data-[link-pending]:bg-muted has-data-[link-pending]:font-medium has-data-[link-pending]:text-foreground",
        current
          ? "bg-muted font-medium"
          : "text-muted-foreground hover:bg-muted/50 hover:text-foreground press:bg-muted/50 press:text-foreground",
      )}
    >
      <span className="min-w-0 flex-1 truncate">{page.label}</span>
      <PageExtras page={page} />
      <Haptic kind="row" silent={current} />
    </Link>
  );
}

function SectionMenu({
  area,
  groups,
  current: href,
  here: current,
  footer,
}: {
  area: string;
  groups: SectionGroup[];
  current?: string;
  here?: { group: SectionGroup; page: SectionPage };
  footer?: NavFooterLink;
}) {
  const [open, setOpen] = useState(false);
  const Link = useShellLink();
  return (
    <BottomSheet
      trigger={
        <Button variant="secondary" className="w-full justify-between @2xl/main:hidden">
          <span className="truncate">
            {current ? (
              <>
                <span className="text-muted-foreground">{current.group.title} /</span> {current.page.label}
              </>
            ) : (
              "Sections"
            )}
          </span>
          <ChevronsUpDown aria-hidden className="text-muted-foreground" />
        </Button>
      }
      open={open}
      onOpenChange={setOpen}
      title={area}
    >
      <div className="flex flex-col gap-3">
        {groups.map((group) => (
          <SectionMenuGroup key={group.title} group={group} current={href} onPick={() => setOpen(false)} />
        ))}
        {footer && (
          <BottomSheetRow asChild onClick={() => setOpen(false)} className="text-muted-foreground">
            <Link href={footer.href}>{footer.label}</Link>
          </BottomSheetRow>
        )}
      </div>
    </BottomSheet>
  );
}

function SectionMenuGroup({
  group,
  current: currentHref,
  onPick,
}: {
  group: SectionGroup;
  current?: string;
  onPick: () => void;
}) {
  const titleId = useId();
  const Link = useShellLink();
  return (
    // A fieldset is for form controls; these are links.
    <div role="group" aria-labelledby={titleId} className="flex flex-col gap-1">
      <GroupLabel level={3} id={titleId} className="px-3">
        {group.title}
      </GroupLabel>
      {group.pages.map((page) => {
        const current = page.href === currentHref;
        return (
          <BottomSheetRow
            key={page.href}
            asChild
            onClick={onPick}
            className="has-data-[link-pending]:bg-muted has-data-[link-pending]:font-medium"
          >
            <Link href={page.href} aria-current={current ? "page" : undefined}>
              <span className="min-w-0 flex-1 truncate">{page.label}</span>
              <PageExtras page={page} pending={!current} />
              {current && <CheckIcon aria-hidden className="shrink-0" />}
            </Link>
          </BottomSheetRow>
        );
      })}
    </div>
  );
}
