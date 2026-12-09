// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { currentPage, SectionFrame, SectionNav } from "./section-nav.js";
import { type SectionPage, ShellProvider } from "./shell.js";

const groups = [
  {
    title: "API",
    pages: [
      { href: "/console/keys", label: "Keys" },
      { href: "/console/playground", label: "Playground" },
    ],
  },
  {
    title: "Operator",
    pages: [
      { href: "/console/operator", label: "Org support" },
      { href: "/console/operator/log", label: "Operator log" },
    ],
  },
];
const outline = [
  ["API", ["Keys", "Playground"]],
  ["Operator", ["Org support", "Operator log"]],
];

function at(path: string, children: ReactNode) {
  return render(<ShellProvider path={path}>{children}</ShellProvider>);
}

function renderNav(path: string) {
  at(path, <SectionNav area="Console" groups={groups} />);
}

const openSheet = (button: string) => userEvent.click(screen.getByRole("button", { name: button }));

function railGroups() {
  return screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => [
      heading.textContent,
      within(heading.nextElementSibling as HTMLElement)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ]);
}

// Each page's group by its accessible name, which comes from the heading it holds.
function sheetGroups() {
  const sheet = screen.getByRole("dialog", { name: "Console" });
  return within(sheet)
    .getAllByRole("heading", { level: 3 })
    .map((heading) => {
      const title = heading.textContent as string;
      const group = within(sheet).getByRole("group", { name: title });
      return [
        title,
        within(group)
          .getAllByRole("link")
          .map((link) => link.textContent),
      ];
    });
}

describe("currentPage", () => {
  it("is the page on its own URL, or the one a path sits under, but never the area's home under it", () => {
    const area = [
      {
        title: "Account",
        pages: [
          { href: "/settings", label: "General" },
          { href: "/settings/keys", label: "Keys" },
        ],
      },
    ];

    expect(currentPage("/settings", area)?.label).toBe("General");
    expect(currentPage("/settings/keys/k1", area)?.label).toBe("Keys");
    expect(currentPage("/settings/nowhere", area)).toBeUndefined();
    expect(currentPage("/settingsx", area)).toBeUndefined();
  });
});

describe("SectionNav", () => {
  it("lists every page in its group, on its own URL", () => {
    renderNav("/console/keys");

    expect(screen.getByRole("navigation", { name: "Console" })).toBeInTheDocument();
    expect(railGroups()).toEqual(outline);
    expect(screen.getByRole("link", { name: "Playground" })).toHaveAttribute("href", "/console/playground");
  });

  it("on a page under Keys marks Keys as the only current page", () => {
    renderNav("/console/keys/k1");

    expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("Keys");
  });

  it("takes the path as a prop over the ShellProvider's", () => {
    at("/console/keys", <SectionNav area="Console" groups={groups} path="/console/playground" />);

    expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("Playground");
  });

  it("marks no page current without a path", () => {
    render(<SectionNav area="Console" groups={groups} />);

    expect(screen.queryByRole("link", { current: "page" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sections" })).toBeInTheDocument();
  });

  it("names the current group and page on the phone's button, which opens a sheet of every page by group", async () => {
    renderNav("/console/operator/log");

    const button = screen.getByRole("button", { name: "Operator / Operator log" });
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    await userEvent.click(button);

    expect(sheetGroups()).toEqual(outline);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    const current = screen.getByRole("link", { current: "page" });
    expect(current).toHaveTextContent("Operator log");
    expect(current.querySelector("svg")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Keys" }).querySelector("svg")).toBeNull();
  });

  it("still opens the sheet from a page the nav leaves out", async () => {
    renderNav("/console/sso");

    await openSheet("Sections");
    expect(sheetGroups()).toEqual(outline);
  });

  it("closes the sheet when a page is picked", async () => {
    renderNav("/console/keys");

    await openSheet("API / Keys");
    // jsdom has no navigation: following the link would leave it on the same page with an error.
    const page = screen.getByRole("link", { name: "Playground" });
    page.addEventListener("click", (event) => event.preventDefault());
    await userEvent.click(page);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the sheet on Escape and hands focus back to its button", async () => {
    renderNav("/console/keys");

    await openSheet("API / Keys");
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "API / Keys" })).toHaveFocus();
  });

  // jsdom joins the badge's words without the spaces a browser puts around them.
  it("keeps a page the plan leaves out listed, with the app's badge for the plan that adds it", async () => {
    function PlanLock({ page, className }: { page: SectionPage & { plan?: string }; className?: string }) {
      if (page.plan !== "memory") return null;
      return (
        <span className={className}>
          <span className="sr-only">needs</span> Plus
        </span>
      );
    }
    render(
      <ShellProvider path="/settings/images" pageBadge={PlanLock}>
        <SectionNav
          area="Settings"
          groups={[
            {
              title: "Chat",
              pages: [
                { href: "/settings/memory", label: "Memory", plan: "memory" },
                { href: "/settings/images", label: "Images", plan: "images" },
              ],
            },
          ]}
        />
      </ShellProvider>,
    );

    const locked = { name: /^Memory\s*needs\s*Plus$/ };
    expect(screen.getByRole("link", locked)).toHaveAttribute("href", "/settings/memory");
    expect(screen.getByRole("link", { name: "Images" })).toBeInTheDocument();
    await openSheet("Chat / Images");
    expect(within(screen.getByRole("dialog")).getByRole("link", locked)).toBeInTheDocument();
  });

  it("navigates with the app's router link, its pending dot inside", () => {
    function RouterLink(props: ComponentProps<"a">) {
      return <a data-router {...props} />;
    }
    function Pending() {
      return <span data-testid="pending" />;
    }
    render(
      <ShellProvider path="/console/keys" linkComponent={RouterLink} linkPending={Pending}>
        <SectionNav area="Console" groups={groups} />
      </ShellProvider>,
    );

    const playground = screen.getByRole("link", { name: "Playground" });
    expect(playground).toHaveAttribute("data-router");
    expect(within(playground).getByTestId("pending")).toBeInTheDocument();
  });
});

describe("SectionFrame", () => {
  it("titles a page the nav leaves out of the viewer's with its own name", () => {
    at(
      "/console/operator",
      <SectionFrame area="Console" groups={groups.slice(0, 1)} titles={groups}>
        <p>Refused</p>
      </SectionFrame>,
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Org support");
    expect(screen.queryByRole("link", { name: "Org support" })).not.toBeInTheDocument();
  });

  it("names a page the nav leaves out on the phone's button, and its sheet still lists only the viewer's pages", async () => {
    at(
      "/console/operator",
      <SectionFrame area="Console" groups={groups.slice(0, 1)} titles={groups}>
        <p>Refused</p>
      </SectionFrame>,
    );

    await openSheet("Operator / Org support");
    expect(sheetGroups()).toEqual(outline.slice(0, 1));
    expect(screen.queryByRole("link", { current: "page" })).not.toBeInTheDocument();
  });

  it("titles a URL the nav doesn't list with the area's name", () => {
    at(
      "/console/usage",
      <SectionFrame area="Console" groups={groups}>
        <p>Usage</p>
      </SectionFrame>,
    );

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Console");
  });

  it("sticks flush to the top edge and covers the gutters without leaving a gap above", () => {
    at(
      "/console/usage",
      <SectionFrame area="Console" groups={groups}>
        <p>Usage</p>
      </SectionFrame>,
    );
    const nav = screen.getByRole("navigation", { name: "Console" });
    expect(nav.className).toContain("sticky top-0");
    expect(nav.className).toContain("-mx-4");
    expect(nav.className).toContain("md:-mx-6");
  });

  it("gives the rail footer link a 44 px touch target on coarse pointers", () => {
    at(
      "/console/keys",
      <SectionFrame area="Console" groups={groups} footer={{ href: "/network/earn", label: "Earn with your GPU" }}>
        <p>Keys</p>
      </SectionFrame>,
    );
    const link = screen.getByRole("link", { name: "Earn with your GPU" });
    expect(link).toHaveAttribute("href", "/network/earn");
    expect(link.className).toContain("pointer-coarse:min-h-11");
    expect(link.className).toContain("pointer-coarse:py-3");
  });
});
