// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { ShellProvider, useShellLink } from "./shell.js";

function RouterLink(props: ComponentProps<"a">) {
  return <a data-router {...props} />;
}

function OwnLink(props: ComponentProps<"a">) {
  return <a data-own {...props} />;
}

function Probe({ own }: { own?: typeof OwnLink }) {
  const Link = useShellLink(own);
  return <Link href="/files">Files</Link>;
}

describe("useShellLink", () => {
  it("is a plain link without a ShellProvider", () => {
    render(<Probe />);

    const link = screen.getByRole("link", { name: "Files" });
    expect(link).toHaveAttribute("href", "/files");
    expect(link).not.toHaveAttribute("data-router");
  });

  it("is the app's router link under a ShellProvider, and a component's own over it", () => {
    render(
      <ShellProvider linkComponent={RouterLink}>
        <Probe />
        <Probe own={OwnLink} />
      </ShellProvider>,
    );

    const [app, own] = screen.getAllByRole("link");
    expect(app).toHaveAttribute("data-router");
    expect(own).toHaveAttribute("data-own");
    expect(own).not.toHaveAttribute("data-router");
  });
});
