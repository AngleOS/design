import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { type ComponentRef, createRef, type ReactNode } from "react";
import { Linking, type Text as NativeText } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as web from "../index.js";
import * as native from "./index.js";
import {
  EmptyState,
  Grid,
  Heading,
  HeadingLevelProvider,
  HStack,
  type NativeTheme,
  Page,
  SectionCard,
  ShellProvider,
  Spacer,
  Stack,
  Text,
  ThemeProvider,
  VStack,
} from "./index.js";

// The React Native build on react-native-web (vitest.config.ts's `native` project): a View is a div and a Text a div
// or span, with the style the component gave it inline.

const theme: NativeTheme = {
  colors: {
    background: "#ffffff",
    foreground: "#010203",
    card: "#0a0b0c",
    "card-foreground": "#0d0e0f",
    primary: "#313233",
    "primary-foreground": "#414243",
    "muted-foreground": "#212223",
    destructive: "#515253",
    success: "#616263",
    border: "#111213",
  },
  radius: 6,
};

/** Renders at a window `width` points wide, under a phone's safe area. */
function renderAt(width: number, ui: ReactNode) {
  vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(width);
  act(() => {
    window.dispatchEvent(new Event("resize"));
  });
  return render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width, height: 844 }, insets: { top: 47, right: 0, bottom: 34, left: 0 } }}
    >
      <ThemeProvider theme={theme}>{ui}</ThemeProvider>
    </SafeAreaProvider>,
  );
}

const phone = 390;
const tablet = 820;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the React Native build's exports", () => {
  // Same names as the web build: an Expo screen and a web page import the same components from @angleos/ui.
  const nativeOnly = [
    "atWidth",
    "breakpointWidths",
    "textStyles",
    "ThemeProvider",
    "useResponsive",
    "useTheme",
  ];

  it("are the web build's names, but for its theme and its responsive helpers", () => {
    const extra = Object.keys(native).filter((name) => !(name in web) && !nativeOnly.includes(name));
    expect(extra).toEqual([]);
    expect(nativeOnly.filter((name) => name in web)).toEqual([]);
  });

  it("include every component the issue names", () => {
    for (const name of ["Page", "VStack", "HStack", "Grid", "Spacer", "Text", "Heading", "SectionCard", "EmptyState"]) {
      expect(native, name).toHaveProperty(name);
      expect(web, name).toHaveProperty(name);
    }
  });

  it("measure the spacing scale in points, 16 to the web's rem", () => {
    for (const [step, rem] of Object.entries(web.space)) {
      expect(native.space[step as web.Space]).toBe(Number.parseFloat(rem) * 16);
    }
  });
});

describe("Stack", () => {
  it("spaces its children by the scale", () => {
    renderAt(phone, <VStack gap="md" padding="lg" paddingX="xs" testID="stack" />);
    const style = screen.getByTestId("stack").style;
    expect(style.flexDirection).toBe("column");
    expect(style.gap).toBe("16px");
    expect(style.paddingTop).toBe("24px");
    expect(style.paddingLeft).toBe("8px");
  });

  it("changes direction at a breakpoint", () => {
    const stack = <Stack direction={{ base: "column", md: "row" }} testID="stack" />;
    const { unmount } = renderAt(phone, stack);
    expect(screen.getByTestId("stack").style.flexDirection).toBe("column");
    unmount();
    renderAt(tablet, stack);
    expect(screen.getByTestId("stack").style.flexDirection).toBe("row");
  });

  it("centres an HStack's children across it, and a Spacer takes the room left", () => {
    renderAt(
      phone,
      <HStack testID="stack">
        <Spacer testID="spacer" />
      </HStack>,
    );
    expect(screen.getByTestId("stack").style.alignItems).toBe("center");
    expect(screen.getByTestId("stack").style.flexDirection).toBe("row");
    expect(screen.getByTestId("spacer").style.flexGrow).toBe("1");
    expect(screen.getByTestId("spacer")).toHaveAttribute("aria-hidden", "true");
  });

  it("lets a grown child shrink, so its text can truncate", () => {
    renderAt(phone, <VStack grow testID="stack" />);
    const style = screen.getByTestId("stack").style;
    expect(style.flexGrow).toBe("1");
    expect(style.minWidth).toBe("0px");
  });
});

describe("Grid", () => {
  it("lays its children out in rows of equal cells, gap apart both ways", () => {
    renderAt(
      phone,
      <Grid columns={3} gap="sm" testID="grid">
        {["a", "b", "c", "d", "e"].map((c) => (
          <Text key={c}>{c}</Text>
        ))}
      </Grid>,
    );
    const grid = screen.getByTestId("grid");
    expect(grid.style.gap).toBe("12px");
    const rows = [...grid.children] as HTMLElement[];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.style.flexDirection).toBe("row");
      expect(row.style.gap).toBe("12px");
      expect(row.children).toHaveLength(3);
    }
    // The last row keeps its empty cell, so d and e stay in the first two columns.
    expect(rows[1]?.children[0]).toHaveTextContent("d");
    expect(rows[1]?.children[2]).toBeEmptyDOMElement();
  });

  it("changes its column count at a breakpoint", () => {
    const grid = (
      <Grid columns={{ base: 1, md: 2 }} testID="grid">
        <Text>a</Text>
        <Text>b</Text>
      </Grid>
    );
    const { unmount } = renderAt(phone, grid);
    expect(screen.getByTestId("grid").children).toHaveLength(2);
    unmount();
    renderAt(tablet, grid);
    expect(screen.getByTestId("grid").children).toHaveLength(1);
  });
});

describe("Text", () => {
  it("sets the web's type scale, in points", () => {
    renderAt(phone, <Text variant="title">Title</Text>);
    const style = screen.getByText("Title").style;
    expect(style.fontSize).toBe("24px");
    expect(style.lineHeight).toBe("32px");
    expect(style.fontWeight).toBe("600");
  });

  it("takes its colours from the theme, and a nested Text keeps its parent's", () => {
    renderAt(
      phone,
      <Text tone="muted">
        Muted <Text variant="callout">nested</Text>
      </Text>,
    );
    expect(screen.getByText("nested").style.color).toBe("");
    expect(screen.getByText(/Muted/).style.color).toBe("rgb(33, 34, 35)");
  });

  it("is the theme's foreground by default, and needs a ThemeProvider: the library has no colours of its own", () => {
    renderAt(phone, <Text>Themed</Text>);
    expect(screen.getByText("Themed").style.color).toBe("rgb(1, 2, 3)");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Text>Unthemed</Text>)).toThrow(/ThemeProvider/);
  });
});

describe("Heading", () => {
  it("is a heading, a headline outside a page's h1 and a title at level 1", () => {
    renderAt(
      phone,
      <>
        <Heading>Section</Heading>
        <HeadingLevelProvider level={1}>
          <Heading>Screen</Heading>
        </HeadingLevelProvider>
      </>,
    );
    expect(screen.getByRole("heading", { name: "Section" }).style.fontSize).toBe("18px");
    expect(screen.getByRole("heading", { name: "Screen" }).style.fontSize).toBe("24px");
  });
});

describe("Page", () => {
  const content = (el: HTMLElement) => el.closest("[data-testid=content]")?.parentElement as HTMLElement;

  it("holds a column page to the narrow width, with a phone's gutters", () => {
    renderAt(
      phone,
      <Page>
        <Text testID="content">Body</Text>
      </Page>,
    );
    const column = content(screen.getByText("Body"));
    expect(column.style.maxWidth).toBe("672px");
    expect(column.style.gap).toBe("16px");
    expect(column.parentElement?.style.paddingLeft).toBe("16px");
  });

  it("widens its gutters and its rhythm on a tablet", () => {
    renderAt(
      tablet,
      <Page width="reading">
        <Text testID="content">Body</Text>
      </Page>,
    );
    const column = content(screen.getByText("Body"));
    expect(column.style.maxWidth).toBe("768px");
    expect(column.style.gap).toBe("24px");
    expect(column.parentElement?.style.paddingLeft).toBe("24px");
  });

  it("centres a center page's content down the screen, on the theme's ground", () => {
    const { container } = renderAt(
      phone,
      <Page layout="center" width="slim">
        <Text testID="content">Sign in</Text>
      </Page>,
    );
    const column = content(screen.getByText("Sign in"));
    expect(column.style.maxWidth).toBe("384px");
    expect(column.parentElement?.style.justifyContent).toBe("center");
    expect(container.querySelector<HTMLElement>("[style*=background-color]")?.style.backgroundColor).toBe(
      "rgb(255, 255, 255)",
    );
  });
});

describe("SectionCard", () => {
  it("is a card in the theme's colours, its title a heading and its description muted", () => {
    renderAt(
      phone,
      <SectionCard title="Voice" description="How it sounds">
        <Text>Row</Text>
      </SectionCard>,
    );
    const title = screen.getByRole("heading", { name: "Voice" });
    const card = title.closest<HTMLElement>("[style*=background-color]");
    expect(card?.style.backgroundColor).toBe("rgb(10, 11, 12)");
    expect(card?.style.borderTopColor).toBe("rgb(17, 18, 19)");
    expect(card?.style.borderTopLeftRadius).toBe("10px");
    expect(screen.getByText("How it sounds").style.color).toBe("rgb(33, 34, 35)");
    expect(within(card as HTMLElement).getByText("Row")).toBeInTheDocument();
  });

  it("attaches headingRef to the section heading", () => {
    const headingRef = createRef<ComponentRef<typeof NativeText>>();
    renderAt(
      phone,
      <SectionCard id="webhook" title="Webhook" headingRef={headingRef}>
        <Text>Row</Text>
      </SectionCard>,
    );
    expect(headingRef.current).toBe(screen.getByRole("heading", { name: "Webhook" }));
  });
});

describe("EmptyState", () => {
  it("goes to an action's href through the shell's navigate", () => {
    const navigate = vi.fn();
    renderAt(
      phone,
      <ShellProvider navigate={navigate}>
        <EmptyState title="No sessions" action={{ label: "Start one", href: "/new" }}>
          Nothing has run yet.
        </EmptyState>
      </ShellProvider>,
    );
    expect(screen.getByRole("heading", { name: "No sessions" }).style.fontSize).toBe("24px");
    fireEvent.click(screen.getByRole("link", { name: "Start one" }));
    expect(navigate).toHaveBeenCalledWith("/new");
  });

  it("opens an href with Linking when the shell can't navigate", () => {
    const openURL = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    renderAt(
      phone,
      <EmptyState title="Empty" action={{ label: "Docs", href: "https://example.com/docs" }}>
        Read the docs.
      </EmptyState>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Docs" }));
    expect(openURL).toHaveBeenCalledWith("https://example.com/docs");
  });

  it("runs an onClick action, but not a disabled one", () => {
    const onClick = vi.fn();
    const { unmount } = renderAt(
      phone,
      <EmptyState title="Empty" action={{ label: "Refresh", onClick, disabled: true }}>
        Nothing yet.
      </EmptyState>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(onClick).not.toHaveBeenCalled();
    unmount();
    renderAt(
      phone,
      <EmptyState title="Empty" action={{ label: "Refresh", onClick }}>
        Nothing yet.
      </EmptyState>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("shows the shell's mark only when asked", () => {
    const mark = () => <Text>MARK</Text>;
    const { unmount } = renderAt(
      phone,
      <ShellProvider mark={mark}>
        <EmptyState title="Welcome">Hello.</EmptyState>
      </ShellProvider>,
    );
    expect(screen.queryByText("MARK")).toBeNull();
    unmount();
    renderAt(
      phone,
      <ShellProvider mark={mark}>
        <EmptyState title="Welcome" mark>
          Hello.
        </EmptyState>
      </ShellProvider>,
    );
    expect(screen.getByText("MARK")).toBeInTheDocument();
  });
});
