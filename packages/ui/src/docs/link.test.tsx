import { render, screen } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it } from "vitest";
import { isStaticFileHref, StaticAwareLink } from "./link.js";

function RouterLink({ href, children, ...props }: React.ComponentPropsWithoutRef<"a"> & { href: string }) {
  return (
    <a href={href} data-router="1" {...props}>
      {children}
    </a>
  );
}

describe("isStaticFileHref", () => {
  it("recognizes same-origin static asset paths and ignores page routes or external URLs", () => {
    expect(isStaticFileHref("/openapi.json")).toBe(true);
    expect(isStaticFileHref("/llms.txt")).toBe(true);
    expect(isStaticFileHref("/files/guide.pdf")).toBe(true);
    expect(isStaticFileHref("/docs/quickstart?file=a.json")).toBe(false);
    expect(isStaticFileHref("/docs/quickstart/")).toBe(false);
    expect(isStaticFileHref("/docs/quickstart")).toBe(false);
    expect(isStaticFileHref("https://example.com/openapi.json")).toBe(false);
    expect(isStaticFileHref("")).toBe(false);
    expect(isStaticFileHref(undefined)).toBe(false);
  });
});

describe("StaticAwareLink", () => {
  it("renders internal page routes through linkComponent", () => {
    render(
      <StaticAwareLink href="/docs/quickstart" linkComponent={RouterLink} className="underline">
        Quickstart
      </StaticAwareLink>,
    );
    const link = screen.getByRole("link", { name: "Quickstart" });
    expect(link).toHaveAttribute("href", "/docs/quickstart");
    expect(link).toHaveAttribute("data-router", "1");
    expect(link).toHaveClass("underline");
  });

  it("falls back to a plain anchor for static files, external/special schemes, hashes, or omitted linkComponent", () => {
    render(
      <>
        <StaticAwareLink href="/openapi.json" linkComponent={RouterLink}>
          OpenAPI
        </StaticAwareLink>
        <StaticAwareLink href="https://example.com/docs" linkComponent={RouterLink}>
          External
        </StaticAwareLink>
        <StaticAwareLink href="mailto:hi@example.com" linkComponent={RouterLink}>
          Email
        </StaticAwareLink>
        <StaticAwareLink href="tel:+15551234567" linkComponent={RouterLink}>
          Phone
        </StaticAwareLink>
        <StaticAwareLink href="#overview" linkComponent={RouterLink}>
          Overview
        </StaticAwareLink>
        <StaticAwareLink href="/docs/plain">Plain</StaticAwareLink>
      </>,
    );

    for (const name of ["OpenAPI", "External", "Email", "Phone", "Overview", "Plain"]) {
      const link = screen.getByRole("link", { name });
      expect(link).not.toHaveAttribute("data-router");
    }
  });
});
