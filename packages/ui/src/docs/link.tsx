import type * as React from "react";
import type { LinkComponent } from "../marketing/types.js";

/**
 * True for static asset paths on the same origin (e.g. `/openapi.json`, `/llms.txt`), which should bypass SPA
 * client-side routers so the framework does not request a non-existent page payload first.
 */
export function isStaticFileHref(href?: string): boolean {
  return /^\/[^?#]*\.\w+$/.test(href ?? "");
}

export interface StaticAwareLinkProps extends React.ComponentPropsWithoutRef<"a"> {
  /** Framework link component used for internal page routes (defaults to plain `<a>`). */
  linkComponent?: LinkComponent;
}

export function StaticAwareLink({ linkComponent: Link, href, ...props }: StaticAwareLinkProps) {
  if (!Link || !href || isStaticFileHref(href) || /^(?:https?:|mailto:|tel:|#)/.test(href)) {
    return <a href={href} {...props} />;
  }
  return <Link href={href} {...props} />;
}
