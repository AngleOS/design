import type * as React from "react";

/** A navigation link rendered by headers, footers, and cards. */
export interface NavLink {
  label: React.ReactNode;
  href: string;
  external?: boolean;
  current?: boolean;
}

/** Optional framework link component (e.g. Next's `Link`), defaulting to native `<a>`. */
export type LinkComponent = React.ElementType<
  Omit<React.ComponentPropsWithoutRef<"a">, "href"> & { href: string }
>;

/** Shared container width presets matching marketing and editorial layouts. */
export type ContainerWidth = "3xl" | "5xl" | "6xl" | "7xl" | "full";

export const containerWidthClass: Record<ContainerWidth, string> = {
  "3xl": "max-w-3xl",
  "5xl": "max-w-5xl",
  "6xl": "max-w-6xl",
  "7xl": "max-w-7xl",
  full: "max-w-none",
};

export function linkProps(link: Pick<NavLink, "href" | "external" | "current">) {
  return {
    href: link.href,
    ...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {}),
    ...(link.current ? { "aria-current": "page" as const } : {}),
  };
}
