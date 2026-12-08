// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button.js";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "./item.js";

function Row({ href, onDelete }: { href?: string; onDelete?: () => void }) {
  return (
    <Item href={href}>
      <ItemContent>
        <ItemTitle>Trip to Rome</ItemTitle>
        <ItemDescription>12 chats</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button onClick={onDelete}>Delete</Button>
      </ItemActions>
    </Item>
  );
}

describe("Item", () => {
  it("lists a group's rows as a list of items", () => {
    render(
      <ItemGroup aria-label="Projects">
        <Row />
        <Row />
      </ItemGroup>,
    );
    const list = screen.getByRole("list", { name: "Projects" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  });

  it("is no list item on its own", () => {
    render(<Row />);
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("with href is a link named by its title, stretched over the row", () => {
    render(
      <ItemGroup>
        <Row href="/projects/trip" />
      </ItemGroup>,
    );
    const link = screen.getByRole("link", { name: "Trip to Rome" });
    expect(link).toHaveAttribute("href", "/projects/trip");
    expect(link).toHaveClass("after:absolute", "after:inset-0");
    expect(screen.getByRole("listitem")).toHaveClass("relative");
  });

  it("renders its link through linkComponent, given the href, the title and the stretched link", () => {
    const AppLink = vi.fn(({ href, className, children }: ComponentProps<"a">) => (
      <a href={href} className={className} data-app-link="">
        {children}
      </a>
    ));
    render(
      <Item href="/projects/trip" linkComponent={AppLink}>
        <ItemContent>
          <ItemTitle>Trip to Rome</ItemTitle>
        </ItemContent>
      </Item>,
    );
    const link = screen.getByRole("link", { name: "Trip to Rome" });
    expect(link).toHaveAttribute("data-app-link");
    expect(link).toHaveAttribute("href", "/projects/trip");
    expect(link).toHaveClass("after:absolute", "after:inset-0");
    expect(AppLink).toHaveBeenCalled();
  });

  it("keeps its actions apart from the link, above it", async () => {
    const onDelete = vi.fn();
    render(<Row href="/projects/trip" onDelete={onDelete} />);
    const remove = screen.getByRole("button", { name: "Delete" });
    expect(screen.getByRole("link")).not.toContainElement(remove);
    expect(remove.parentElement).toHaveClass("relative", "z-10");
    await userEvent.click(remove);
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it.each([
    ["outline", "border"],
    ["plain", "gap-1"],
  ] as const)("draws an %s group", (variant, className) => {
    render(
      <ItemGroup variant={variant} aria-label="Projects">
        <Row />
      </ItemGroup>,
    );
    expect(screen.getByRole("list")).toHaveClass(className);
  });

  it("does not defer layout of variable-height rows with content-visibility:auto", () => {
    render(
      <ItemGroup variant="outline" aria-label="Connectors">
        <Row />
      </ItemGroup>,
    );
    const row = screen.getByRole("listitem");
    expect(row.className).not.toContain("content-visibility");
    expect(row.className).not.toContain("contain-intrinsic-size");
  });
});
