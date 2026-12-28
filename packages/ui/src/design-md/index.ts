// DESIGN.md for any theme: the design system as one Markdown file for coding agents (the awesome-design-md format:
// atmosphere, colour roles, type, components, layout, states, do's and don'ts, a prompt guide). The library's own
// rules are written here once; the colours, fonts and radius come from the theme a client passes, and a brand file
// adds identity (palette names, fonts, logo, motifs). `angleos-design-md` (cli.ts) runs it from the command line.
// The motion, prose-measure and rendered-check rules are adapted from google-gemini/demolab's gemini-frontend-design
// skill (Apache-2.0), in our words (AngleOS/projects#927).
import {
  type ContrastPair,
  DEFAULT_CONTRAST_PAIRS,
  checkThemeTokens,
  contrastRatio,
  measureThemeContrast,
  parseCssColor,
  parseThemeBlocks,
} from "../checks/theme.js";
import { formatViolations } from "../checks/types.js";
import { themeColors } from "../theme.js";

/** A section of the generated file, for a brand's `lead` (before the library's text) and `more` (after it). */
export type DesignSectionId =
  | "atmosphere"
  | "palette"
  | "typography"
  | "tokens"
  | "components"
  | "layout"
  | "states"
  | "dos"
  | "prompts";

/** A brand's identity, which the theme can't hold. Every field is optional, and each is Markdown where it is prose. */
export type DesignBrand = {
  /** The product or brand: the file's title. */
  name?: string;
  /** The comment at the top, saying where the file comes from (defaults to this generator and the theme's file). */
  header?: string;
  /** The opening paragraph, under the title. */
  intro?: string;
  /** Section 1: the look and feel, in a sentence or a paragraph. */
  atmosphere?: string;
  /** What the brand calls its light (`:root`) and dark (`.dark`) themes, e.g. "Paper" and "Night". */
  themeNames?: { light?: string; dark?: string };
  /** The named colours. The palette section and its contrast columns appear only with one. */
  palette?: { name: string; hex: string; role: string; token?: string }[];
  /** The font families, by `--font-<role>` (sans, mono, display). */
  fonts?: { role: string; family: string; use: string }[];
  /** The CSS an app imports, replacing the default (Tailwind, the library's styles, the theme). */
  setup?: string;
  /** Brand sections after the library's, e.g. the logo and a motif. */
  sections?: { title: string; body: string }[];
  /** Rules first in the do's and don'ts. */
  do?: string[];
  dont?: string[];
  /** Prompts for the guide; one whose ask matches a default replaces it. */
  prompts?: { ask: string; answer: string }[];
  /** More checks for the guide's "Before finishing" line. */
  beforeFinishing?: string[];
  /** Markdown at the start of a section. */
  lead?: Partial<Record<DesignSectionId, string>>;
  /** Markdown at the end of a section. */
  more?: Partial<Record<DesignSectionId, string>>;
};

export type DesignMdOptions = {
  /** The theme stylesheet: `:root` and `.dark`, and any variant classes, setting every `themeTokens` token. */
  theme: string;
  brand?: DesignBrand;
  /** The theme's file, for the header and the CSS import (defaults to "./theme.css"). */
  themeImport?: string;
};

type Component = { module: string; names: string[]; use: string };

/** Which component does which job, by module of `src/components`. A test fails when a component module has none. */
export const componentCatalogue: { group: string; components: Component[] }[] = [
  {
    group: "Layout",
    components: [
      { module: "stack", names: ["VStack", "HStack", "Stack", "Wrap", "Spacer"], use: "Every column and row: `gap` and `padding` take a step of the spacing scale (`gap=\"md\"`), `direction`, `gap` and `padding` can change per breakpoint, `as` picks a semantic element. `Wrap` breaks onto more lines; a `Spacer` pushes what follows to the far end. Never `flex gap-*` in app code." },
      { module: "grid", names: ["Grid"], use: "Equal columns, `columns={{ base: 1, md: 3 }}`: cards, plans, a settings page's fields side by side." },
      { module: "text", names: ["Text"], use: "Copy at one of six sizes (`title`, `headline`, `body`, `callout`, `footnote`, `caption`) in one of the tones (`muted`, `danger`, `success`); `truncate` cuts it to one line." },
      { module: "heading", names: ["Heading"], use: "A heading whose level comes from its place: a page sets 1, each section the level below. `variant` sets its size alone; `level` overrides the level as a last resort." },
    ],
  },
  {
    group: "Actions",
    components: [
      { module: "button", names: ["Button"], use: "Any action. `default` (`bg-primary`) for the one main action of a view; `secondary` or `outline` for the others; `ghost` in toolbars and rows; `destructive` for delete; `link` inline. Every variant keeps the `--control` height." },
      { module: "icon-action", names: ["IconAction"], use: "An action shown as an icon alone. It names itself in a tooltip and to screen readers; never a bare icon `Button`." },
      { module: "color-scheme-toggle", names: ["ColorSchemeToggle"], use: "The one light/dark switch: an icon of the scheme it switches to, in a site header's `actions` or an app's top bar. Pair it with `colorSchemeScript` in `<head>`." },
      { module: "copy-button", names: ["CopyButton"], use: "The one copy affordance: shows a check for a second and says \"Copied\" to screen readers." },
      { module: "toggle", names: ["Toggle"], use: "One on/off button in a toolbar (bold, pin)." },
      { module: "toggle-group", names: ["ToggleGroup"], use: "A row of on/off buttons, or one pick of a few that can be cleared." },
      { module: "segmented-control", names: ["SegmentedControl"], use: "One choice of a few, all in view, always one picked: a list's filter (All · Running · Failed) or a view (Grid · List)." },
      { module: "haptic", names: ["Haptic"], use: "A haptic on a tap. Selection controls (`Switch`, `Toggle`, `ToggleGroup`, `SegmentedControl`, `Checkbox`, `RadioGroupItem`, `TabsTrigger`) and `BottomSheet` detents play by default (`haptics={false}` turns one off); buttons, menu items and rows stay off unless asked for (`<Button haptics>`) or under `HapticsProvider level=\"all\"`. `HapticsProvider level=\"off\"` (or `enabled={false}`) is the off switch; nothing plays on a desktop or under reduced motion. Put `<Haptic />` last inside any other positioned control." },
      { module: "dropdown-menu", names: ["DropdownMenu"], use: "A thing's secondary actions behind a \"More\" button. On a phone, a `BottomSheet`." },
      { module: "command", names: ["Command", "CommandDialog", "CommandPopover", "useCommandPages"], use: "A searchable list of commands or things. `CommandPopover` anchors one to its button (a bottom sheet on a phone); `useCommandPages` steps into a page of choices, Backspace stepping back; `CommandLoading` and `CommandError` for results the server finds." },
      { module: "command-palette", names: ["CommandPaletteProvider", "usePaletteCommands", "CommandPaletteGroups"], use: "The app's one ⌘K palette: the provider at the root, each page adding its commands while mounted, a CommandDialog rendering them." },
    ],
  },
  {
    group: "Forms",
    components: [
      { module: "field", names: ["Field", "FieldLabel", "FieldDescription", "FieldError", "FieldSet"], use: "Every form control's label, help text and error, laid out one way. `FieldSet` and `FieldLegend` group related fields." },
      { module: "label", names: ["Label"], use: "A control's name where a `Field` doesn't fit." },
      { module: "input", names: ["Input"], use: "One line of text. `preset` says what it holds (`email`, `username`, `current-password`, `new-password`, `one-time-code`, `tel`, `name`, `street-address`, `postal-code`) and sets its type, autofill and keyboard; give it a `FieldLabel` and a `name`." },
      { module: "textarea", names: ["Textarea"], use: "Several lines of text." },
      { module: "composer", names: ["Composer", "ComposerInput", "ComposerSubmit"], use: "A message to write and send: a chat's box, a comment, a reply. Enter sends (⌘/Ctrl+Enter with `submitOn=\"mod-enter\"`), Send turns into Stop while `busy`. A chat's, with commands, mentions and files, is `AIComposer` from `@angleos/ui/ai`." },
      { module: "input-group", names: ["InputGroup"], use: "An input with an icon, a prefix or a button inside its edge." },
      { module: "search-input", names: ["SearchInput"], use: "A list's search field: an icon, the query and a clear button; Escape clears it." },
      { module: "native-select", names: ["NativeSelect"], use: "One of a list, in a form: the platform's own picker, best on a phone." },
      { module: "checkbox", names: ["Checkbox"], use: "An independent yes or no in a form, or a row's selection." },
      { module: "switch", names: ["Switch"], use: "A setting that takes effect at once, with no Save." },
      { module: "radio-group", names: ["RadioGroup"], use: "Low-level radio primitives for custom option rows." },
      { module: "radio-group-fieldset", names: ["RadioGroupFieldSet"], use: "One of a few options in a form: `<fieldset>`, `<legend>`, `RadioGroup`, optional hint and error, in `vertical` rows or `card` options." },
      { module: "form-actions", names: ["FormActions"], use: "A form's buttons: the primary first, then the others, then a status line (\"Saved\"). `sticky` keeps them on a phone's screen under a long form." },
    ],
  },
  {
    group: "Overlays",
    components: [
      { module: "responsive-dialog", names: ["ResponsiveDialog"], use: "An edit, rename or share of a few fields: a dialog from `md` up, a sheet from the bottom on a phone. Prefer it to `Dialog` for a form." },
      { module: "dialog", names: ["Dialog"], use: "A focused task over the page that isn't a phone form." },
      { module: "alert-dialog", names: ["AlertDialog"], use: "A question that must be answered before going on." },
      { module: "confirm-dialog", names: ["ConfirmDialog"], use: "Confirming a destructive or irreversible action; a failure shows inside it, which stays open for another try." },
      { module: "sheet", names: ["Sheet"], use: "A panel from an edge: filters, a thing's details, navigation on a phone." },
      { module: "bottom-sheet", names: ["BottomSheet"], use: "What a phone shows instead of a popover or menu: it rises from the bottom edge and closes with a swipe down." },
      { module: "popover", names: ["Popover"], use: "Rich content anchored to its trigger: a picker, a small form." },
      { module: "tooltip", names: ["Tooltip"], use: "A control's name or a short hint on hover and focus; never content a touch user needs." },
    ],
  },
  {
    group: "Lists and content",
    components: [
      { module: "item", names: ["Item", "ItemGroup"], use: "Every list of things: rows with a title, a description and actions. `href` makes the whole row a link." },
      { module: "table-header-row", names: ["TableHeaderRow"], use: "A table's header row (`<thead>` + `<tr>` + `<th scope=\"col\">`): column labels, optional `left`, `center` or `right` alignment, and screen-reader-only headers (`srOnly`) for action or row-label columns." },
      { module: "card", names: ["Card"], use: "A bounded group of related content and actions. Not for every row of a list." },
      { module: "tabs", names: ["Tabs"], use: "Views of one thing, one at a time." },
      { module: "collapsible", names: ["Collapsible"], use: "A secondary section shown or hidden in place." },
      { module: "separator", names: ["Separator"], use: "A divider between groups (`variant=\"line\"` hairline or `variant=\"hatch\"` 45-degree diagonal rule for heading underlines and band breaks)." },
      { module: "avatar", names: ["Avatar", "AvatarGroup"], use: "A person or an organisation, with a fallback of initials." },
      { module: "code-block", names: ["CodeBlock"], use: "Code, commands, logs and diffs: highlighted, numbered and foldable when long." },
      { module: "code-line", names: ["CodeLine"], use: "One line to copy, such as an install command, without loading CodeBlock's highlighter." },
    ],
  },
  {
    group: "Feedback and status",
    components: [
      { module: "alert", names: ["Alert"], use: "A message in the page: `info`, `caution` or `destructive`. A banner shown above every page of an area passes `role=\"status\"`." },
      { module: "toast", names: ["Toaster", "toast"], use: "A short confirmation or error after an action, clear of the top bar and the composer, and above an open dialog; an error's words come from `formatUserError()`. Import `toast` from `@angleos/ui`, never from a toast library." },
      { module: "status-badge", names: ["StatusBadge", "PlanBadge"], use: "What a thing is doing, said one way in every list: `failed`, `attention`, `running`, `done` or `neutral`, each with its own icon so it doesn't rest on colour." },
      { module: "badge", names: ["Badge"], use: "A label or a count." },
      { module: "progress", names: ["Progress"], use: "Progress whose end is known." },
      { module: "spinner", names: ["Spinner"], use: "A wait of unknown length inside a control or a small area." },
      { module: "skeleton", names: ["Skeleton"], use: "The shape of content that is loading." },
    ],
  },
  {
    group: "App shell",
    components: [
      { module: "sidebar", names: ["SidebarProvider", "Sidebar"], use: "The app's navigation: collapsed below `lg`, a sheet on a phone." },
      { module: "keyboard-frame", names: ["KeyboardFrame", "KeyboardFrameBody", "KeyboardFrameFooter"], use: "A screen whose footer stays on a phone's keyboard: a chat and its composer, a reply box, a form's action bar. The header stays in view and the body's latest line above the footer." },
      { module: "visible-viewport", names: ["VisibleViewport"], use: "Not needed: text fields, dialogs and sheets keep themselves above a phone's keyboard. A fixed footer of the app's own reads `--keyboard-inset` from `useKeyboardEngine()`." },
      { module: "shell", names: ["ShellProvider"], use: "Once at the app's root: the router's link, the brand's mark and the current path, so no page passes them." },
      { module: "page-transition", names: ["PageTransition", "startPageTransition"], use: "Around the part of the layout that changes with the route: a link or push carrying `pageTransitionTypes.forward` or `.back` moves the page, the browser's back gesture doesn't." },
    ],
  },
  {
    group: "Pages",
    components: [
      { module: "page", names: ["Page", "PageColumn"], use: "Every page's frame, in place of `<main>` and its margins. `PageColumn` (in `SidebarInset`) gives the gutters; `Page` the width and the space between blocks. `layout=\"center\"` (a sign-in card) and `layout=\"document\"` (a legal page) are screens of their own and render the `main` landmark." },
      { module: "page-header", names: ["PageHeader", "BackLink"], use: "Every page's h1, with its description, actions and menu; `back` puts the way back above it, `area` the area's name." },
      { module: "page-sidebar-trigger", names: ["WithSidebarTrigger"], use: "A row that starts with the sidebar's button on a phone or with the sidebar closed. `PageHeader` uses it." },
      { module: "section-card", names: ["SectionCard"], use: "A titled section of a page (an h2) in a card: a settings group, a form. Pass `headingRef` to focus its heading programmatically." },
      { module: "section-header", names: ["SectionHeader", "GroupLabel"], use: "A section's h2, description and actions without a card." },
      { module: "section-nav", names: ["SectionFrame", "SectionNav"], use: "An area with its own pages, as settings: a rail beside the page where there's room, a button and a sheet on a phone." },
      { module: "empty-state", names: ["EmptyState", "EmptyNote"], use: "A page with nothing in it yet, and an empty list or a search with no matches inside one; each with one action." },
      { module: "page-skeletons", names: ["PageSkeleton", "ListSkeleton"], use: "A page or a part of one while it loads, as one `status` for screen readers." },
      { module: "state-title", names: ["StateTitle"], use: "An empty or error state's title: an h1 alone on a page, an h2 inside one." },
    ],
  },
];

const blocksList: { path: string; names: string[]; use: string }[] = [
  { path: "marketing", names: ["SiteHeader", "Hero", "Section", "Steps", "ThemeScope", "FeatureGrid", "Screenshot", "DeviceFrame", "PricingGrid", "ComparisonTable", "FactList", "FaqList", "Cta", "PostIndex", "PostArticle", "SiteFooter", "JsonLd"], use: "a product's site, built from its blocks rather than from scratch" },
  { path: "docs", names: ["Callout", "Steps", "DocsCardGrid", "mdxComponents"], use: "documentation pages and MDX" },
  { path: "ai", names: ["AIComposer", "ActiveTools", "DictateButton", "MessageScroller", "Message", "Bubble", "StreamingMarkdown", "ToolCall", "Reasoning", "ModelPicker"], use: "a chat with a model: its composer, messages, streaming replies, tool calls and reasoning" },
];

// What each semantic token is (README.md, "Theming"). A token missing here still gets its row.
const IS: Record<string, string> = {
  background: "the page",
  foreground: "text on the page",
  sunken: "recessed wells below `background`: search and address fields, code blocks, composers",
  card: "cards",
  popover: "menus, popovers, tooltips",
  primary: "the main action and the brand's colour",
  secondary: "a quieter action",
  muted: "subdued surfaces; `muted-foreground` is secondary text",
  accent: "hover and selected rows",
  destructive: "danger: delete, errors (text on its 10% tint)",
  caution: "warnings, needs-attention states",
  success: "success and done states",
  border: "dividers",
  input: "form control edges",
  ring: "the focus ring",
  sidebar: "the app sidebar's own set",
  "code-keyword": "syntax highlighting and diffs (4.5:1 on `sunken` and `muted`)",
};
const isOf = (t: string): string =>
  IS[t] ??
  (t.endsWith("-foreground")
    ? `text on \`${t.replace(/-foreground$/, "")}\``
    : t.startsWith("sidebar-")
      ? `the sidebar's \`${t.slice(8)}\``
      : t.startsWith("code-")
        ? "syntax highlighting"
        : "");

const DEFAULT_FONT_USE: Record<string, string> = {
  sans: "UI and body text",
  mono: "code, labels, technical surfaces",
  display: "brand moments, 18 px and up; falls back to `--font-sans`",
};

const DEFAULT_PROMPTS: { ask: string; answer: string }[] = [
  { ask: "A settings page", answer: "`@angleos/ui` components on `bg-background`, `text-sm`, `gap-2` rows at `--control` height, one `text-2xl` h1, `bg-primary` for the one main action. No display face." },
  { ask: "A list of things", answer: "an `ItemGroup` of `Item`s, a `SearchInput` and a `SegmentedControl` filter above it, a `StatusBadge` on each row that has a state, `Skeleton` rows while it loads, and an empty state that says why it's empty and offers one next action." },
  { ask: "An edit form", answer: "`Field`s (label, help, error) in a `ResponsiveDialog` for a few fields or a page for many, then `FormActions`, the primary first; errors in `FieldError`, a failed save in its status line." },
  { ask: "A sign-in or landing hero", answer: "the dark theme (`.dark`), a `font-display` headline at `text-4xl` or more, one `bg-primary` action; `Hero` from `@angleos/ui/marketing` on a site." },
];

const row = (cells: string[]): string => `| ${cells.join(" | ")} |`;
const table = (head: string[], rows: string[][]): string =>
  [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
const code = (s: string): string => `\`${s}\``;
// Rounded down, so a pair just under its minimum never reads as passing.
const ratioText = (r: number | undefined, min = 4.5): string =>
  r === undefined ? "n/a" : `${(Math.floor(r * 10) / 10).toFixed(1)}:1${r < min ? ` (under ${min}:1)` : ""}`;

const isDark = (value: string | undefined): boolean => {
  const c = value === undefined ? undefined : parseCssColor(value);
  if (!c) return false;
  const white = { r: 1, g: 1, b: 1, a: 1 };
  const black = { r: 0, g: 0, b: 0, a: 1 };
  return contrastRatio(white, c) > contrastRatio(black, c);
};

/**
 * Writes a DESIGN.md for a theme that passes `checkThemeTokens`, with a brand's identity when given. Throws, listing
 * the violations, when the theme misses a token. Classes other than `:root` and `.dark` that set `--background` are
 * the theme's variants, and are held to the same tokens.
 */
export function designMd({ theme, brand = {}, themeImport = "./theme.css" }: DesignMdOptions): string {
  const blocks = parseThemeBlocks(theme);
  const root = blocks[":root"] ?? {};
  const dark = blocks[".dark"] ?? {};
  const variants = Object.keys(blocks).filter((s) => s !== ":root" && s !== ".dark" && "background" in blocks[s]!);
  const violations = checkThemeTokens(theme, { file: themeImport, extraSelectors: variants });
  if (violations.length > 0) throw new Error(`The theme misses tokens:\n${formatViolations(violations)}`);

  const lightName = brand.themeNames?.light;
  const darkName = brand.themeNames?.dark;
  const rootIsDark = isDark(root.background);
  const valueOf = (block: Record<string, string>, t: string): string | undefined => block[t] ?? root[t];
  const contrastOf = (selector: string, pairs: readonly ContrastPair[]) =>
    measureThemeContrast(theme, { selectors: [selector], pairs }).map((m) => m.ratio);
  const sectionIds: (DesignSectionId | { title: string; body: string })[] = [
    "atmosphere",
    ...(brand.palette?.length ? (["palette"] as const) : []),
    "typography",
    "tokens",
    "components",
    "layout",
    "states",
    ...(brand.sections ?? []),
    "dos",
    "prompts",
  ];
  const num = (id: DesignSectionId): number => sectionIds.indexOf(id) + 1;
  const wrap = (id: DesignSectionId, body: string): string =>
    [brand.lead?.[id], body, brand.more?.[id]].filter(Boolean).join("\n\n");

  const name = brand.name;
  const header =
    brand.header ??
    `Generated by angleos-design-md (@angleos/ui) from ${themeImport}${brand.name ? " and a brand file" : ""}. Don't edit:
     change the theme and run it again.`;

  const lightLabel = lightName ? `${lightName} (light)` : "Light (`:root`)";
  const darkLabel = darkName ? `${darkName} (dark)` : "Dark (`.dark`)";
  const colours = themeColors.filter((t) => !t.startsWith("chart-"));
  const charts = themeColors.filter((t) => t.startsWith("chart-"));
  const radius = root.radius ?? "";

  const sections: Record<DesignSectionId, () => string> = {
    atmosphere: () =>
      wrap(
        "atmosphere",
        [
          brand.atmosphere ??
            `${name ?? "The product"}'s look is its theme: \`${themeImport}\` sets the semantic tokens of section ${num("tokens")} on \`:root\`, a ${rootIsDark ? "dark" : "light"} ground by default, and again on \`.dark\`${variants.length ? `, with ${variants.length} more grounds as classes` : ""}. Its primary colour marks the main action; its fonts and corner radius carry the rest of its character.`,
          "Working UI stays familiar and dense: a theme reskins the same layout, components and density rather than redesigning them. Brand moments (sign-in, welcome, the site, social cards) carry the display face; chat, settings and consoles don't.",
        ].join("\n\n"),
      ),

    palette: () => {
      const darkSel = rootIsDark ? ":root" : ".dark";
      const lightSel = rootIsDark ? ".dark" : ":root";
      const on = (sel: string, hex: string): string => {
        const bg = parseCssColor(valueOf(blocks[sel] ?? {}, "background") ?? "");
        const fg = parseCssColor(hex);
        return bg && fg ? ratioText(contrastRatio(fg, bg), 0) : "n/a";
      };
      const darkCol = `On ${darkName ?? "the dark ground"}`;
      const lightCol = `On ${lightName ?? "the light ground"}`;
      return wrap(
        "palette",
        [
          `Hard-code none of these in an app: use the semantic tokens (section ${num("tokens")}).`,
          table(
            ["Name", "Hex", "RGB", "Role", darkCol, lightCol],
            (brand.palette ?? []).map((c) => {
              const rgb = parseCssColor(c.hex);
              return [
                `**${c.name}**${c.token ? ` (${code(c.token)})` : ""}`,
                code(c.hex),
                rgb ? [rgb.r, rgb.g, rgb.b].map((v) => Math.round(v * 255)).join(", ") : "",
                c.role,
                on(darkSel, c.hex),
                on(lightSel, c.hex),
              ];
            }),
          ),
        ].join("\n\n"),
      );
    },

    typography: () => {
      const roles = ["sans", "mono", "display"];
      const fonts = brand.fonts ?? [];
      const byRole = (r: string) => fonts.find((f) => f.role === r);
      const rows = [...roles, ...fonts.map((f) => f.role).filter((r) => !roles.includes(r))].map((r) => {
        const f = byRole(r);
        const stack = root[`font-${r}`];
        return fonts.length
          ? [r, f ? `**${f.family}**` : "", f?.use ?? DEFAULT_FONT_USE[r] ?? "", stack ? code(stack) : ""]
          : [r, f?.use ?? DEFAULT_FONT_USE[r] ?? "", stack ? code(stack) : ""];
      });
      return wrap(
        "typography",
        [
          table(fonts.length ? ["Role", "Family", "Use", "CSS stack"] : ["Role", "Use", "CSS stack"], rows),
          [
            "- The theme names the families as `--font-sans`, `--font-mono` and `--font-display` (`font-sans`, `font-mono`,",
            "  `font-display`) and loads them itself (`@font-face` or `next/font`); components never name a family.",
            "- App copy is a `Text` or a `Heading` at one of six sizes: `title` (`text-2xl` semibold, the page's h1) · `headline`",
            "  (`text-lg` semibold, a card's or section's heading) · `body` (`text-sm`) · `callout` (`text-sm` medium, a row's",
            "  name) · `footnote` (`text-xs`, help and meta) · `caption` (`text-xs` medium, a group's label).",
            "- Type scale: Tailwind's, in rem: `text-xs` 12 px (captions, labels) · `text-sm` 14 px (controls, dense lists, desktop",
            "  body) · `text-base` 16 px (reading copy; the minimum for inputs on touch) · `text-lg` 18 px (dialog and card titles)",
            "  · `text-xl` 20 px · `text-2xl` 24 px (the page's h1) · `text-3xl` … `text-6xl` 30–60 px (docs, editorial, heroes).",
            "  No arbitrary sizes (`text-[13px]`).",
            "- Reading prose (docs, help, articles) is no wider than 65ch (`max-w-prose`), and its paragraphs and lists share",
            "  one size: no larger lead paragraph, no list shrunk to caption size.",
            "- `font-display` only at 18 px and up, for brand moments; never for dense UI, table cells or controls.",
          ].join("\n"),
        ].join("\n\n"),
      );
    },

    tokens: () => {
      const setup =
        brand.setup ??
        `@import "tailwindcss";\n@import "@angleos/ui/styles.css";\n@import "${themeImport}";   /* light: :root; .dark for dark */`;
      const pairs = DEFAULT_CONTRAST_PAIRS;
      const light = contrastOf(":root", pairs);
      const darkRatios = contrastOf(".dark", pairs);
      const parts = [
        `Build UI from \`@angleos/ui\` (Radix, Tailwind v4). Its components name no colour, font or mark: they read only the semantic tokens below, and the theme sets them:`,
        "```css\n" + setup + "\n```",
        "Write `bg-background`, `text-muted-foreground`, `bg-primary text-primary-foreground`, `border-border`,\n`ring-ring`, `rounded-lg`: never a palette class (Tailwind's own colours), a hex value or a colour function in app code, so every\ntheme works. App code that needs a new colour role adds a token to the theme, not a literal.",
        table(
          ["Token", lightLabel, darkLabel, "Is"],
          colours.map((t) => [code(`--${t}`), code(root[t] ?? ""), dark[t] ? code(dark[t]) : "as light", isOf(t)]),
        ),
        `Also: \`--${charts[0]}\` … \`--${charts.at(-1)}\` (data series${charts.some((t) => dark[t]) ? "" : ", the same in every theme"}), \`--radius\` and the fonts.`,
        `\`:root\` is the ${rootIsDark ? "dark" : "light"} default${lightName && !rootIsDark ? `, ${lightName}` : ""}, and \`.dark\` on \`<html>\`${darkName ? ` (${darkName})` : ""} the ${rootIsDark ? "other" : "dark"} one.${variants.length ? " A class below sets its own ground on a page or a surface; give the dark ones `.dark` as well, for the `dark:` variants." : ""}`,
      ];
      if (variants.length) {
        parts.push(
          table(
            ["Class", "Scheme", "Ground", "Primary", "Text"],
            variants.map((sel) => {
              const b = blocks[sel] ?? {};
              const [text] = contrastOf(sel, [{ foreground: "foreground", background: "background" }]);
              return [
                code(sel),
                isDark(valueOf(b, "background")) ? "dark" : "light",
                code(valueOf(b, "background") ?? ""),
                code(valueOf(b, "primary") ?? ""),
                `${code(valueOf(b, "foreground") ?? "")} (${ratioText(text)})`,
              ];
            }),
          ),
        );
      }
      parts.push(
        "Text pairs hold WCAG AA (4.5:1), checked by `checkThemeContrast` from `@angleos/ui/checks`:",
        table(
          ["Pair", lightLabel, darkLabel],
          pairs.map((p, i) => [
            p.label?.replace(/--([\w-]+)/g, "`--$1`") ?? `\`--${p.foreground}\` on \`--${p.background}\``,
            ratioText(light[i], p.minRatio),
            ratioText(darkRatios[i], p.minRatio),
          ]),
        ),
      );
      return wrap("tokens", parts.join("\n\n"));
    },

    components: () =>
      wrap(
        "components",
        [
          "One component per job: reach for the one below before building another, and keep its variants rather than restyling it. Each has a story in the library's Storybook.",
          ...componentCatalogue.map(
            (g) =>
              `**${g.group}**\n\n${table(
                ["Component", "Use it for"],
                g.components.map((c) => [c.names.map(code).join(", "), c.use]),
              )}`,
          ),
          blocksList
            .map((b) => `- \`@angleos/ui/${b.path}\`, for ${b.use}: ${b.names.map(code).join(", ")}.`)
            .join("\n"),
        ].join("\n\n"),
      ),

    layout: () =>
      wrap(
        "layout",
        [
          "- Mobile first: lay a page out at 375 px, then widen it. One shell frames every page (`SidebarProvider`, `Sidebar`,",
          "  `SidebarInset`, `PageColumn`), and each page is a `Page` with one `PageHeader`, its `text-2xl` h1.",
          "- Spacing: one scale in every theme, `--space-*` in `@angleos/ui/styles.css`: `none` 0 · `2xs` 4 px · `xs` 8 ·",
          "  `sm` 12 · `md` 16 · `lg` 24 · `xl` 32 · `2xl` 48 · `3xl` 64. A theme never sets it. Lay a page out with `VStack`,",
          "  `HStack` and `Grid` and give their `gap` and `padding` a step: `xs` between controls in a row, `md` between a",
          "  form's fields, inside a card and as a phone's gutters, `lg` between groups and as a wider screen's gutters",
          "  (`PageColumn` and `Page` set them), `xl` between sections. Round a value between two steps to the nearer one;",
          "  no arbitrary values (`p-[13px]`).",
          "- Controls in a row share one height, `--control`: 32 px, 44 px on touch (`@angleos/ui/styles.css`); `--control-lg`",
          "  for a large one. A variant never changes a control's height, and an app never overrides it (`h-9` on a `Button`).",
          "- Native feel: an app people install or work in sets `data-app-shell` on `<html>`, so the page doesn't rubber-band",
          "  or pull to refresh and its chrome (`nav`, tab and tool bars, buttons, whatever it marks `data-chrome`) doesn't",
          "  select. A content site leaves it off and keeps selection, bounce and the back swipe. A full-height frame is",
          "  `h-dvh` or `min-h-svh`, never `100vh`.",
          `- Radius: \`--radius\` is \`${radius}\` (\`rounded-lg\`); \`rounded-sm\` ×0.6, \`rounded-md\` ×0.8, \`rounded-xl\` ×1.4,`,
          "  `rounded-2xl` ×1.8, `rounded-3xl` ×2.2, `rounded-4xl` ×2.6.",
          "- Depth comes from surface tokens, not shadows: `card` and `popover` sit raised a step off `background`, while",
          "  `sunken` sits a step below `background` for inset wells (search and address fields, code blocks, composer fields),",
          "  divided by `border`. Focus shows `ring`.",
          "- Marketing and static sites: alternate `Section` `band` grounds (`default`, `muted`, `inverse`) and use",
          "  `Section`'s `pattern=\"grid\" | \"grid-subtle\"` and `rule=\"hatch\"` (or `Separator variant=\"hatch\"`) for",
          "  architectural structure. Pair an inverse dark hero with `SiteHeader` `sticky overHero` (and",
          "  `observeHeaderOverHero` in static Astro headers) so light-mode pages transition cleanly to a frosted light",
          "  header past the hero. When `og:site_name` is set, capitalize the text after `<site_name>: ` in `og:title` so",
          "  iMessage link cards don't start lowercase when the site prefix is stripped.",
        ].join("\n"),
      ),

    states: () =>
      wrap(
        "states",
        [
          "- Every control has a role and a name: native elements first (`<button>`, `<a href>`, `<label>`), and an icon-only",
          "  action is an `IconAction`. Focus is always visible, as `--ring`; never remove an outline without it.",
          "- Text holds 4.5:1 under every theme (section " + num("tokens") + "), and a state never rests on colour alone:",
          "  `StatusBadge` gives each an icon, an error says what went wrong in words.",
          "- Touch targets are 44 px on a coarse pointer.",
          "- Motion shows a change of state or where something went, never decoration. In app code a transition names its",
          "  properties (`transition-colors`, `transition-opacity`, `transition-[opacity,transform]`; never",
          "  `transition-all` or `transition: all`), runs `duration-(--duration-fast)` (150 ms) to",
          "  `duration-(--duration-slow)` (250 ms) with `ease-out`, and prefers `transform`, `opacity` and `clip-path`,",
          "  which don't lay the page out again (the `layout-transition` check). Nothing loops while idle but a `Spinner`",
          "  or `Skeleton` for work in progress. Motion honours `prefers-reduced-motion`.",
          "- A press answers a finger at once, on a touch screen only: a control shrinks to `--press-scale`, a row takes its",
          "  hover colour after `--press-delay`, and both settle back over `--duration-fast`. `@angleos/ui`'s components",
          "  have it; give your own `pressControl` or `pressRow`. `data-press=\"off\"` on `<html>` or any element turns it",
          "  off.",
          "- A route change in an app moves only through `PageTransition`: a link or push carries",
          "  `pageTransitionTypes.forward`, the app's own back `pageTransitionTypes.back`, and the browser's back gesture",
          "  gets no second animation. A multi-page site opts in with `@angleos/ui/transitions/cross-document.css`.",
          "- Loading: a `Skeleton` in the shape of the content, a `Spinner` inside the control that started it, `Progress`",
          "  when the end is known. Keep the layout still as it fills in.",
          "- Empty: short copy that says why it's empty and one concrete next action, as a `Button`.",
          "- Errors: the lightest surface that fits the scope: a field's `FieldError`, an `Alert` over a section, a toast for",
          "  a background action. The words come from `formatUserError()`, never a raw error or stack.",
          "- Destructive actions confirm in a `ConfirmDialog` naming what goes; `destructive` text passes AA on `--background`",
          "  and on its 10% tint.",
          "- Copy: a label says what happens next (\"Save changes\", not \"OK\"). Status words are the five of `StatusBadge`.",
        ].join("\n"),
      ),

    dos: () => {
      const list = (rules: string[]): string => rules.map((r) => `- ${r}`).join("\n");
      return wrap(
        "dos",
        `Do:\n${list([
          ...(brand.do ?? []),
          "Style components with the semantic tokens and Tailwind's scales; let the theme pick the colours.",
          "Keep the UI familiar: the theme is a reskin, not a new layout.",
          `Use the component for the job (section ${num("components")}) before building one.`,
          "Run the library's checks in the app's tests: `runUiChecks`, `checkThemeTokens` and `checkThemeContrast` from\n  `@angleos/ui/checks`.",
        ])}\n\nDon't:\n${list([
          ...(brand.dont ?? []),
          "Hard-code a palette colour, hex value or font in app code, or restyle `@angleos/ui` components with literals.",
          "Use arbitrary sizes or spacing (`text-[13px]`, `p-[13px]`), or change a control's height.",
          "Use the display face in dense, working UI.",
          "Put a small uppercase label (an eyebrow) above a heading, a pill badge above a hero's h1, or an icon on top of\n  each card in a row of identical cards: the heading names the section.",
          "Draw square CSS corner-tick gradients on `rounded-*` frames (`border-radius` clips them into jagged corner artifacts).",
        ])}`,
      );
    },

    prompts: () => {
      const own = brand.prompts ?? [];
      const prompts = [
        ...DEFAULT_PROMPTS.map((p) => own.find((o) => o.ask === p.ask) ?? p),
        ...own.filter((o) => !DEFAULT_PROMPTS.some((p) => p.ask === o.ask)),
      ];
      const finish = [
        "no hex values or palette classes in app code",
        "contrast AA under every theme",
        "the changed screens looked at in screenshots at 375 px and at a desktop width (the first screen and scrolled), with no horizontal overflow, clipped words or overlapping elements",
        ...(brand.beforeFinishing ?? []),
      ];
      return wrap(
        "prompts",
        [
          ...prompts.map((p) => `- "${p.ask}": ${p.answer}`),
          `- Before finishing: ${finish.slice(0, -1).join(", ")}${finish.length > 1 ? ", " : ""}${finish.at(-1)}.`,
        ].join("\n"),
      );
    },
  };

  const titles: Record<DesignSectionId, string> = {
    atmosphere: "Visual theme and atmosphere",
    palette: "Colour palette and roles",
    typography: "Typography",
    tokens: "Semantic tokens and themes",
    components: "Components: which to use",
    layout: "Layout: spacing, radius, depth",
    states: "States and accessibility",
    dos: "Do's and don'ts",
    prompts: "Agent prompt guide",
  };

  const body = sectionIds.map((s, i) =>
    typeof s === "string" ? `## ${i + 1}. ${titles[s]}\n\n${sections[s]()}` : `## ${i + 1}. ${s.title}\n\n${s.body}`,
  );

  const intro =
    brand.intro ??
    `${name ? `${name}'s` : "This product's"} design system, for coding agents and people writing UI for it. Read it before writing UI.\nComponents come from \`@angleos/ui\`, styled by the theme in \`${themeImport}\`.`;

  return `<!-- ${header} -->\n# DESIGN.md${name ? `: ${name}` : ""}\n\n${intro}\n\n${body.join("\n\n")}\n`;
}
