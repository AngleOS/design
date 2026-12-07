import { ArrowLeft, Rss } from "lucide-react";
import type * as React from "react";
import { cn } from "../lib/utils.js";
import { type LinkComponent, linkProps, type NavLink } from "./types.js";

export interface PostItem {
  slug: string;
  title: string;
  summary: string;
  /** ISO date string, e.g. `"2026-12-07"`. */
  date: string;
  href: string;
  tag?: string;
  readingTime?: string;
  draft?: boolean;
}

export interface FeedLinks {
  rss?: string;
  atom?: string;
}

/** Format an ISO calendar date (`YYYY-MM-DD`) in UTC so SSR and browser renders always agree. */
export function formatPostDate(isoDate: string, locale = "en-US"): string {
  const date = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export interface PostCardProps extends React.ComponentProps<"article"> {
  post: PostItem;
  /** `list` for clean divided editorial rows; `card` for bordered surface cards in grids. */
  variant?: "list" | "card";
  headingAs?: "h2" | "h3";
  locale?: string;
  linkComponent?: LinkComponent;
}

export function PostCard({
  post,
  variant = "list",
  headingAs: Heading = "h2",
  locale = "en-US",
  linkComponent: Link = "a",
  className,
  ...props
}: PostCardProps) {
  return (
    <article
      data-slot="post-card"
      data-variant={variant}
      className={cn(
        "flex flex-col gap-2",
        variant === "card" && "h-full rounded-xl border border-border bg-card p-5 text-card-foreground",
        className,
      )}
      {...props}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
        <time dateTime={post.date}>{formatPostDate(post.date, locale)}</time>
        {post.tag && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-foreground">{post.tag}</span>
          </>
        )}
        {post.readingTime && (
          <>
            <span aria-hidden="true">·</span>
            <span>{post.readingTime}</span>
          </>
        )}
        {post.draft && (
          <span className="rounded-full border border-dashed border-border px-2 py-0.5 text-xs">Draft</span>
        )}
      </div>
      <Heading className={cn("font-semibold tracking-tight", variant === "card" ? "text-lg" : "text-xl")}>
        <Link
          href={post.href}
          className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {post.title}
        </Link>
      </Heading>
      <p className="text-muted-foreground">{post.summary}</p>
    </article>
  );
}

export interface PostListProps extends React.ComponentProps<"div"> {
  posts: readonly PostItem[];
  variant?: "list" | "cards";
  columns?: 2 | 3;
  headingAs?: "h2" | "h3";
  emptyMessage?: React.ReactNode;
  locale?: string;
  linkComponent?: LinkComponent;
}

export function PostList({
  posts,
  variant = "list",
  columns = 2,
  headingAs = "h2",
  emptyMessage = "No posts yet.",
  locale = "en-US",
  linkComponent,
  className,
  ...props
}: PostListProps) {
  if (posts.length === 0) {
    return (
      <div data-slot="post-list" data-empty="true" className={className} {...props}>
        <p className="text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div data-slot="post-list" data-variant={variant} className={className} {...props}>
      <ol
        className={cn(
          variant === "cards"
            ? cn("grid gap-4", columns === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2")
            : "flex flex-col divide-y divide-border border-t border-border",
        )}
      >
        {posts.map((post) => (
          <li key={post.slug} className={cn(variant === "list" && "py-6")}>
            <PostCard
              post={post}
              variant={variant === "cards" ? "card" : "list"}
              headingAs={headingAs}
              locale={locale}
              linkComponent={linkComponent}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

export interface PostIndexProps extends Omit<React.ComponentProps<"div">, "title"> {
  title: React.ReactNode;
  description?: React.ReactNode;
  posts: readonly PostItem[];
  feeds?: FeedLinks;
  variant?: "list" | "cards";
  columns?: 2 | 3;
  emptyMessage?: React.ReactNode;
  locale?: string;
  linkComponent?: LinkComponent;
}

export function PostIndex({
  title,
  description,
  posts,
  feeds,
  variant = "list",
  columns = 2,
  emptyMessage = "No posts yet.",
  locale = "en-US",
  linkComponent,
  className,
  ...props
}: PostIndexProps) {
  const hasFeeds = Boolean(feeds?.rss || feeds?.atom);
  return (
    <div data-slot="post-index" className={cn("flex flex-col gap-10", className)} {...props}>
      <header className="flex flex-col gap-4">
        <h1 className="text-4xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description && <p className="text-lg text-muted-foreground">{description}</p>}
        {hasFeeds && (
          <p className="flex items-center gap-3 text-sm text-muted-foreground">
            <Rss className="size-4" aria-hidden="true" />
            {feeds?.rss && (
              <a href={feeds.rss} className="underline underline-offset-4 hover:text-foreground">
                RSS
              </a>
            )}
            {feeds?.atom && (
              <a href={feeds.atom} className="underline underline-offset-4 hover:text-foreground">
                Atom
              </a>
            )}
          </p>
        )}
      </header>
      <PostList
        posts={posts}
        variant={variant}
        columns={columns}
        emptyMessage={emptyMessage}
        locale={locale}
        linkComponent={linkComponent}
      />
    </div>
  );
}

export interface PostArticleProps extends Omit<React.ComponentProps<"div">, "title"> {
  title: React.ReactNode;
  date: string;
  back?: NavLink;
  tag?: string;
  readingTime?: string;
  author?: React.ReactNode;
  draft?: boolean;
  draftNotice?: React.ReactNode;
  locale?: string;
  linkComponent?: LinkComponent;
}

export function PostArticle({
  title,
  date,
  back,
  tag,
  readingTime,
  author,
  draft = false,
  draftNotice = "Draft: not published yet.",
  locale = "en-US",
  linkComponent: Link = "a",
  className,
  children,
  ...props
}: PostArticleProps) {
  return (
    <div data-slot="post-article" className={cn("flex flex-col gap-8", className)} {...props}>
      {back && (
        <Link
          data-slot="back-link"
          {...linkProps(back)}
          className="inline-flex items-center gap-2 self-start text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
      )}
      <article className="flex flex-col gap-4">
        <header className="mb-4 flex flex-col gap-2">
          <h1 className="text-4xl font-semibold tracking-tight text-foreground">{title}</h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
            <time dateTime={date}>{formatPostDate(date, locale)}</time>
            {tag && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-foreground">{tag}</span>
              </>
            )}
            {readingTime && (
              <>
                <span aria-hidden="true">·</span>
                <span>{readingTime}</span>
              </>
            )}
            {author && (
              <>
                <span aria-hidden="true">·</span>
                <span>{author}</span>
              </>
            )}
          </div>
        </header>
        {draft && (
          <p
            data-slot="draft-notice"
            className="rounded-lg border border-dashed border-border p-3 text-sm text-muted-foreground"
          >
            {draftNotice}
          </p>
        )}
        {children}
      </article>
    </div>
  );
}
