import { Check } from "lucide-react";
import * as React from "react";
import {
  ActiveTools,
  AIComposer,
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
  Bubble,
  BubbleContent,
  BubbleGroup,
  BubbleReactions,
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtStep,
  ChainOfThoughtThought,
  ChainOfThoughtTool,
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  Context,
  ContextContent,
  ContextContentBody,
  ContextContentHeader,
  ContextTrigger,
  DictateButton,
  InlineCitationCard,
  InlineCitationCardBody,
  InlineCitationCardTrigger,
  InlineCitationLink,
  InlineCitationPageCard,
  InlineCitationQuote,
  InlineCitationSource,
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  ModelPicker,
  PastedTextChips,
  Plan,
  PlanContent,
  PlanDescription,
  PlanTrigger,
  Queue,
  QueueItem,
  QueueItemAction,
  QueueItemActions,
  QueueItemAttachments,
  QueueItemContent,
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger,
  StreamingMarkdown,
  Suggestion,
  Suggestions,
  Task,
  TaskItem,
  ToolCall,
  ToolCallContent,
  ToolCallHeader,
  ToolCallInput,
  ToolCallOutput,
} from "../src/ai/index.js";
import {
  Callout,
  createMdxComponents,
  DocsCard,
  DocsCardGrid,
  StaticAwareLink,
  Step,
  Steps as DocsSteps,
} from "../src/docs/index.js";
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
  AlertTitle,
  AreaHeader,
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
  BackLink,
  Badge,
  BottomSheet,
  BottomSheetBackRow,
  BottomSheetRow,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  CodeBlock,
  CodeLine,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  ColorSchemeToggle,
  Command,
  CommandBreadcrumb,
  CommandDialog,
  CommandEmpty,
  CommandError,
  CommandFooter,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandPaletteGroups,
  CommandPaletteProvider,
  CommandPopover,
  CommandSeparator,
  CommandShortcut,
  Composer,
  ComposerActions,
  ComposerAttachments,
  ComposerBanner,
  ComposerInput,
  ComposerSubmit,
  ConfirmDialog,
  CopyButton,
  CopyButtonView,
  type LinkComponent as CoreLinkComponent,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  EmptyNote,
  EmptyState,
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
  FormActions,
  Grid,
  GridSkeleton,
  GroupLabel,
  grammarName,
  Haptic,
  HapticsProvider,
  Heading,
  HeadingLevelProvider,
  HStack,
  highlight,
  IconAction,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
  type InputPreset,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  KeyboardFrame,
  KeyboardFrameBody,
  KeyboardFrameFooter,
  Label,
  ListSkeleton,
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
  Page,
  PageColumn,
  PageHeader,
  PageSidebarTrigger,
  PageSidebarTriggers,
  PageSkeleton,
  PageTransition,
  PlanBadge,
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  Progress,
  prefersReducedMotion,
  RadioGroup,
  RadioGroupFieldSet,
  type RadioGroupFieldSetLayout,
  RadioGroupItem,
  type RadioGroupOption,
  ResponsiveDialog,
  SearchInput,
  SectionCard,
  SectionFrame,
  SectionHeader,
  SectionNav,
  SectionSkeleton,
  SegmentedControl,
  Separator,
  SettingsSkeleton,
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetDragHandle,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  ShellProvider,
  Sidebar,
  SidebarCollapseButton,
  SidebarContent,
  SidebarContext,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  Skeleton,
  Spacer,
  Spinner,
  Stack,
  StateTitle,
  StatusBadge,
  Switch,
  type TableHeaderAlign,
  type TableHeaderColumn,
  type TableHeaderColumnInput,
  TableHeaderRow,
  TableSkeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  Textarea,
  Toaster,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
  type Token,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  TranscriptSkeleton,
  useReducedMotion,
  VisibleViewport,
  VStack,
  WithSidebarTrigger,
  Wrap,
} from "../src/index.js";
import {
  ComparisonTable,
  Cta,
  DeviceFrame,
  FactList,
  FaqList,
  FeatureGrid,
  Hero,
  JsonLd,
  type LinkComponent,
  Steps as MarketingSteps,
  PostArticle,
  PostCard,
  PostIndex,
  PostList,
  PricingCard,
  PricingGrid,
  Screenshot,
  Section,
  SiteFooter,
  SiteHeader,
  ThemeScope,
} from "../src/marketing/index.js";

// Compile-time type assertions checked by `npm run typecheck` (`tsc --noEmit`).
type Assert<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

// --- LinkComponent assignability ---

interface UrlObject {
  pathname?: string | null;
  query?: Record<string, string>;
}

type NextLikeLinkProps = Omit<React.ComponentPropsWithoutRef<"a">, "href"> & {
  href: string | UrlObject;
  prefetch?: boolean | null;
  replace?: boolean;
  scroll?: boolean;
};

// Mirrors `next/link` (ForwardRefExoticComponent with required `href: string | UrlObject`).
declare const NextLikeLink: React.ForwardRefExoticComponent<
  NextLikeLinkProps & React.RefAttributes<HTMLAnchorElement>
>;

// Plain function component with required `href: string`.
function StrictHrefLink({
  href,
  children,
  ...props
}: Omit<React.ComponentPropsWithoutRef<"a">, "href"> & { href: string }) {
  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}

// Component requiring an extra non-anchor prop must NOT be assignable to LinkComponent.
declare function IncompatibleLink(props: { to: string; children?: React.ReactNode }): React.ReactNode;

const nativeAnchor: LinkComponent = "a";
const nextLink: LinkComponent = NextLikeLink;
const strictHrefLink: LinkComponent = StrictHrefLink;
// @ts-expect-error incompatible required prop `to`
const badLink: LinkComponent = IncompatibleLink;

void nativeAnchor;
void nextLink;
void strictHrefLink;
void badLink;

// The root entry exports the same LinkComponent type, for an app that wraps Item.
type _CoreLinkComponent = Assert<Equal<CoreLinkComponent, LinkComponent>>;

// Verify every component accepting `linkComponent` accepts NextLikeLink directly.
export function LinkComponentConsumerCheck() {
  return (
    <>
      <SiteHeader
        brand="Acme"
        links={[{ label: "Docs", href: "/docs" }]}
        primaryAction={<a href="/start">Start</a>}
        linkComponent={NextLikeLink}
      />
      <SiteFooter
        columns={[{ title: "Company", links: [{ label: "About", href: "/about" }] }]}
        linkComponent={NextLikeLink}
      />
      <FeatureGrid
        items={[{ title: "Fast", description: "Instant", link: { label: "More", href: "/more" } }]}
        linkComponent={NextLikeLink}
      />
      <FaqList
        items={[{ question: "Q?", answer: "A.", more: { label: "Docs", href: "/docs" } }]}
        linkComponent={NextLikeLink}
      />
      <PostCard
        post={{ slug: "a", title: "A", summary: "B", date: "2026-12-07", href: "/blog/a" }}
        linkComponent={NextLikeLink}
      />
      <PostList
        posts={[{ slug: "a", title: "A", summary: "B", date: "2026-12-07", href: "/blog/a" }]}
        linkComponent={NextLikeLink}
      />
      <PostIndex
        title="Blog"
        posts={[{ slug: "a", title: "A", summary: "B", date: "2026-12-07", href: "/blog/a" }]}
        linkComponent={NextLikeLink}
      />
      <PostArticle
        title="A"
        date="2026-12-07"
        back={{ label: "Blog", href: "/blog" }}
        linkComponent={NextLikeLink}
      >
        Body
      </PostArticle>
      <DocsCard title="Quickstart" href="/docs/quickstart" linkComponent={NextLikeLink} />
      <StaticAwareLink href="/docs/quickstart" linkComponent={NextLikeLink}>
        Quickstart
      </StaticAwareLink>
      <Item href="/docs" linkComponent={NextLikeLink}>
        <ItemTitle>Docs</ItemTitle>
      </Item>
      <BackLink href="/docs" label="Docs" linkComponent={NextLikeLink} />
      <ShellProvider linkComponent={NextLikeLink}>
        <div />
      </ShellProvider>
    </>
  );
}

// --- createMdxComponents return type ---

function CustomAnchor({
  href,
  prefetch,
  children,
}: {
  href: string;
  prefetch?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <a href={href} data-prefetch={prefetch ? "1" : undefined}>
      {children}
    </a>
  );
}

const defaultMdx = createMdxComponents();
const overriddenMdx = createMdxComponents({
  a: CustomAnchor,
  Badge: ({ label }: { label: string }) => <span>{label}</span>,
});

// Overriding `a` replaces its type instead of intersecting with default `mdxComponents.a`.
type _DefaultHasH2 = Assert<Equal<typeof defaultMdx.h2, typeof overriddenMdx.h2>>;
type _OverrideReplacesA = Assert<Equal<typeof overriddenMdx.a, typeof CustomAnchor>>;
type _OverrideAddsBadge = Assert<Equal<Parameters<typeof overriddenMdx.Badge>[0], { label: string }>>;

export function MdxComponentsConsumerCheck() {
  const { h2: H2, a: A, Badge } = overriddenMdx;
  const { a: DefaultA } = defaultMdx;
  return (
    <>
      <H2>Heading</H2>
      <A href="/docs" prefetch>
        Docs
      </A>
      <DefaultA href="/docs">Default</DefaultA>
      <Badge label="New" />
    </>
  );
}

// --- Layout and text: `as` takes the element's own props, and only the elements each one stands for ---

export function LayoutConsumerCheck() {
  return (
    <VStack as="form" action="/save" gap={{ base: "sm", md: "lg" }} padding="md">
      <Stack direction={{ base: "column", md: "row" }} as="section" aria-label="Filters" />
      <HStack as="nav" justify="between" />
      <Grid as="ul" columns={{ base: 1, md: 3 }} gap="md" />
      <Text as="label" htmlFor="name" variant="callout" tone="muted" />
      <Heading level={1} variant="title" />
      {/* @ts-expect-error a span isn't a layout element */}
      <VStack as="span" />
      {/* @ts-expect-error a div has no action: only as="form" does */}
      <VStack action="/save" />
      {/* @ts-expect-error 4 isn't a step of the spacing scale */}
      <HStack gap={4} />
      {/* @ts-expect-error 13 columns is more than the grid has classes for */}
      <Grid columns={13} />
      {/* @ts-expect-error a heading is a Heading, not Text as="h1" */}
      <Text as="h1" />
      {/* @ts-expect-error a Heading's level comes from where it sits; `as` isn't how to change it */}
      <Heading as="h3" />
    </VStack>
  );
}

// --- Input presets: one of the named ones, on Input and InputGroupInput alike ---

export function PresetChecks() {
  return (
    <>
      <Input preset="one-time-code" />
      <InputGroupInput preset="email" autoComplete="username" />
      {/* @ts-expect-error "password" isn't a preset: say which one, current-password or new-password */}
      <Input preset="password" />
    </>
  );
}

type _PresetNames = Assert<
  Equal<
    InputPreset,
    | "email"
    | "username"
    | "current-password"
    | "new-password"
    | "one-time-code"
    | "tel"
    | "name"
    | "street-address"
    | "postal-code"
  >
>;

type _UseReducedMotion = Assert<Equal<typeof useReducedMotion, () => boolean>>;
type _PrefersReducedMotion = Assert<Equal<typeof prefersReducedMotion, () => boolean>>;
type _GrammarName = Assert<Equal<typeof grammarName, (language: string) => string | null>>;
type _Highlight = Assert<Equal<typeof highlight, (code: string, language: string) => Promise<Token[][] | null>>>;
type _Token = Assert<Equal<Token, { content: string; style: React.CSSProperties }>>;

// --- RadioGroupFieldSet: generic inference from options and empty-string initial controlled value ---

type _RadioLayout = Assert<Equal<RadioGroupFieldSetLayout, "vertical" | "card">>;

export function RadioGroupFieldSetChecks() {
  type Reason = "bug" | "billing";
  const options: readonly RadioGroupOption<Reason>[] = [
    { value: "bug", label: "Bug" },
    { value: "billing", label: "Billing" },
  ];
  const [value, setValue] = React.useState<Reason | "">("");

  return (
    <>
      <RadioGroupFieldSet
        legend="Reason"
        options={options}
        value={value}
        onValueChange={(next) => {
          const typed: Reason = next;
          setValue(typed);
        }}
        layout="card"
      />
      <RadioGroupFieldSet
        legend="Reason"
        options={options}
        // @ts-expect-error "unknown" is not in Reason | ""
        value="unknown"
      />
      <RadioGroupFieldSet
        legend="Reason"
        options={options}
        // @ts-expect-error only "vertical" and "card" are valid layouts
        layout="grid"
      />
    </>
  );
}

// --- TableHeaderRow: alignment union, mixed shorthand/object columns, no children ---

type _TableHeaderAlign = Assert<Equal<TableHeaderAlign, "left" | "center" | "right">>;

export function TableHeaderRowChecks() {
  const columns: readonly TableHeaderColumnInput[] = [
    "When",
    { label: "Took", align: "right" },
    { label: "Status", align: "center" },
    { label: "Actions", srOnly: true },
  ];
  const col: TableHeaderColumn = { label: "Detail", align: "left" };

  return (
    <table>
      <TableHeaderRow columns={[...columns, col]} />
      <TableHeaderRow
        columns={[
          // @ts-expect-error "justify" is not a valid TableHeaderAlign
          { label: "Bad", align: "justify" },
        ]}
      />
      {/* @ts-expect-error TableHeaderRow takes columns, not children */}
      <TableHeaderRow columns={["When"]}>
        <tr />
      </TableHeaderRow>
    </table>
  );
}

// --- Public component export coverage across `.`, `/marketing`, `/docs`, and `/ai` ---

export function CoreComponentsConsumerCheck() {
  const groups = [{ title: "Settings", pages: [{ href: "/settings/general", label: "General" }] }];
  return (
    <HapticsProvider level="selection">
      <CommandPaletteProvider>
        <SidebarProvider>
          <SidebarContext value={null}>
            <TooltipProvider>
              <HeadingLevelProvider>
                <Page>
                  <PageColumn>
                    <PageSidebarTriggers>
                      <PageSidebarTrigger />
                      <WithSidebarTrigger />
                    </PageSidebarTriggers>
                    <PageHeader title="Overview" />
                    <PageTransition>
                      <Alert>
                        <AlertTitle>Notice</AlertTitle>
                        <AlertDescription>Details</AlertDescription>
                      </Alert>
                      <AlertDialog>
                        <AlertDialogTrigger>Open</AlertDialogTrigger>
                        <AlertDialogPortal>
                          <AlertDialogOverlay />
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogMedia />
                              <AlertDialogTitle>Delete?</AlertDialogTitle>
                              <AlertDialogDescription>Cannot undo.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction>Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialogPortal>
                      </AlertDialog>
                      <AvatarGroup>
                        <Avatar>
                          <AvatarImage src="/a.png" alt="A" />
                          <AvatarFallback>A</AvatarFallback>
                          <AvatarBadge />
                        </Avatar>
                        <AvatarGroupCount>+2</AvatarGroupCount>
                      </AvatarGroup>
                      <Badge>New</Badge>
                      <BottomSheet open={false} onOpenChange={() => {}} title="Actions">
                        <SheetDragHandle />
                        <BottomSheetBackRow onClick={() => {}} />
                        <BottomSheetRow>Row</BottomSheetRow>
                      </BottomSheet>
                      <Button>Go</Button>
                      <Card>
                        <CardHeader>
                          <CardTitle>Title</CardTitle>
                          <CardDescription>Description</CardDescription>
                          <CardAction>Action</CardAction>
                        </CardHeader>
                        <CardContent>Body</CardContent>
                        <CardFooter>Footer</CardFooter>
                      </Card>
                      <Checkbox />
                      <Collapsible>
                        <CollapsibleTrigger>Toggle</CollapsibleTrigger>
                        <CollapsibleContent>Hidden</CollapsibleContent>
                      </Collapsible>
                      <CodeBlock code="const x = 1;" />
                      <CodeLine code="x = 1" />
                      <Command>
                        <CommandBreadcrumb pages={["Root"]} onBack={() => {}} />
                        <CommandInput />
                        <CommandList>
                          <CommandEmpty>None</CommandEmpty>
                          <CommandError>Failed</CommandError>
                          <CommandLoading>Loading</CommandLoading>
                          <CommandGroup>
                            <CommandItem>
                              Run <CommandShortcut>⌘R</CommandShortcut>
                            </CommandItem>
                          </CommandGroup>
                          <CommandPaletteGroups />
                          <CommandSeparator />
                        </CommandList>
                        <CommandFooter />
                      </Command>
                      <CommandDialog />
                      <CommandPopover open={false} onOpenChange={() => {}} title="Pick">
                        <div />
                      </CommandPopover>
                      <Composer onSubmit={() => {}}>
                        <ComposerBanner />
                        <ComposerAttachments />
                        <ComposerInput />
                        <ComposerActions>
                          <ComposerSubmit />
                        </ComposerActions>
                      </Composer>
                      <ColorSchemeToggle />
                      <CopyButton text="abc" label="Copy" />
                      <CopyButtonView label="Copy" copied={false} />
                      <ConfirmDialog
                        open={false}
                        onOpenChange={() => {}}
                        title="Confirm"
                        description="Proceed?"
                        confirm="Yes"
                        confirming="Working"
                        onConfirm={async () => {}}
                      />
                      <Dialog>
                        <DialogTrigger>Open</DialogTrigger>
                        <DialogPortal>
                          <DialogOverlay />
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Dialog</DialogTitle>
                              <DialogDescription>Desc</DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                              <DialogClose>Close</DialogClose>
                            </DialogFooter>
                          </DialogContent>
                        </DialogPortal>
                      </Dialog>
                      <DropdownMenu>
                        <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
                        <DropdownMenuPortal>
                          <DropdownMenuContent>
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuGroup>
                              <DropdownMenuItem>
                                Edit <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
                              </DropdownMenuItem>
                              <DropdownMenuCheckboxItem>Check</DropdownMenuCheckboxItem>
                              <DropdownMenuRadioGroup value="a">
                                <DropdownMenuRadioItem value="a">A</DropdownMenuRadioItem>
                              </DropdownMenuRadioGroup>
                              <DropdownMenuSub>
                                <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent>
                                  <DropdownMenuItem>Sub</DropdownMenuItem>
                                </DropdownMenuSubContent>
                              </DropdownMenuSub>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                          </DropdownMenuContent>
                        </DropdownMenuPortal>
                      </DropdownMenu>
                      <EmptyState title="Empty">
                        <EmptyNote>Nothing here.</EmptyNote>
                      </EmptyState>
                      <FieldSet>
                        <FieldLegend>Account</FieldLegend>
                        <FieldGroup>
                          <Field>
                            <FieldLabel>Name</FieldLabel>
                            <FieldContent>
                              <FieldTitle>Title</FieldTitle>
                              <FieldDescription>Desc</FieldDescription>
                              <FieldError>Err</FieldError>
                            </FieldContent>
                          </Field>
                        </FieldGroup>
                        <FieldSeparator />
                      </FieldSet>
                      <FormActions />
                      <Haptic />
                      <IconAction label="Close" />
                      <InputGroup>
                        <InputGroupAddon>
                          <InputGroupText>$</InputGroupText>
                          <InputGroupButton>Clear</InputGroupButton>
                        </InputGroupAddon>
                        <InputGroupTextarea />
                      </InputGroup>
                      <ItemGroup>
                        <Item>
                          <ItemMedia />
                          <ItemContent>
                            <ItemTitle>Item</ItemTitle>
                            <ItemDescription>Desc</ItemDescription>
                          </ItemContent>
                          <ItemActions />
                        </Item>
                      </ItemGroup>
                      <KeyboardFrame>
                        <KeyboardFrameBody />
                        <KeyboardFrameFooter />
                      </KeyboardFrame>
                      <Label>Name</Label>
                      <GridSkeleton />
                      <ListSkeleton />
                      <PageSkeleton />
                      <SectionSkeleton />
                      <SettingsSkeleton />
                      <TableSkeleton />
                      <TranscriptSkeleton />
                      <NativeSelect>
                        <NativeSelectOptGroup label="G">
                          <NativeSelectOption value="a">A</NativeSelectOption>
                        </NativeSelectOptGroup>
                      </NativeSelect>
                      <Popover>
                        <PopoverAnchor />
                        <PopoverTrigger>Open</PopoverTrigger>
                        <PopoverContent>
                          <PopoverHeader>
                            <PopoverTitle>Info</PopoverTitle>
                            <PopoverDescription>Desc</PopoverDescription>
                          </PopoverHeader>
                        </PopoverContent>
                      </Popover>
                      <Progress value={50} />
                      <RadioGroup>
                        <RadioGroupItem value="a" />
                      </RadioGroup>
                      <ResponsiveDialog title="Details" />
                      <SearchInput label="Search" value="" onValueChange={() => {}} />
                      <SectionCard>
                        <SectionHeader title="Section" />
                        <GroupLabel>Group</GroupLabel>
                      </SectionCard>
                      <AreaHeader area="Settings" groups={groups} />
                      <SectionFrame area="Settings" groups={groups}>
                        <SectionNav area="Settings" groups={groups} />
                      </SectionFrame>
                      <SegmentedControl
                        label="View"
                        value="list"
                        onValueChange={() => {}}
                        segments={[{ value: "list", label: "List" }]}
                      />
                      <Separator />
                      <Sheet>
                        <SheetTrigger>Open</SheetTrigger>
                        <SheetContent>
                          <SheetHeader>
                            <SheetTitle>Sheet</SheetTitle>
                            <SheetDescription>Desc</SheetDescription>
                          </SheetHeader>
                          <SheetFooter>
                            <SheetClose>Close</SheetClose>
                          </SheetFooter>
                        </SheetContent>
                      </Sheet>
                      <Sidebar>
                        <SidebarHeader>
                          <SidebarInput />
                          <SidebarCollapseButton />
                        </SidebarHeader>
                        <SidebarContent>
                          <SidebarGroup>
                            <SidebarGroupLabel>Nav</SidebarGroupLabel>
                            <SidebarGroupAction />
                            <SidebarGroupContent>
                              <SidebarMenu>
                                <SidebarMenuItem>
                                  <SidebarMenuButton>Home</SidebarMenuButton>
                                  <SidebarMenuAction />
                                  <SidebarMenuBadge>1</SidebarMenuBadge>
                                  <SidebarMenuSub>
                                    <SidebarMenuSubItem>
                                      <SidebarMenuSubButton>Sub</SidebarMenuSubButton>
                                    </SidebarMenuSubItem>
                                  </SidebarMenuSub>
                                </SidebarMenuItem>
                                <SidebarMenuSkeleton />
                              </SidebarMenu>
                            </SidebarGroupContent>
                          </SidebarGroup>
                          <SidebarSeparator />
                        </SidebarContent>
                        <SidebarFooter />
                        <SidebarRail />
                      </Sidebar>
                      <SidebarInset>
                        <SidebarTrigger />
                      </SidebarInset>
                      <Skeleton />
                      <Spinner />
                      <Spacer />
                      <Wrap />
                      <StateTitle level={1}>Empty</StateTitle>
                      <PlanBadge plan="Pro" />
                      <StatusBadge status="done" />
                      <Switch />
                      <Tabs defaultValue="a">
                        <TabsList>
                          <TabsTrigger value="a">A</TabsTrigger>
                        </TabsList>
                        <TabsContent value="a">Body</TabsContent>
                      </Tabs>
                      <Textarea />
                      <Toaster />
                      <Toggle>Bold</Toggle>
                      <ToggleGroup type="single">
                        <ToggleGroupItem value="a">A</ToggleGroupItem>
                      </ToggleGroup>
                      <Tooltip>
                        <TooltipTrigger>Hover</TooltipTrigger>
                        <TooltipContent>Tip</TooltipContent>
                      </Tooltip>
                      <VisibleViewport />
                    </PageTransition>
                  </PageColumn>
                </Page>
              </HeadingLevelProvider>
            </TooltipProvider>
          </SidebarContext>
        </SidebarProvider>
      </CommandPaletteProvider>
    </HapticsProvider>
  );
}

export function MarketingComponentsConsumerCheck() {
  const plan = { id: "pro", name: "Pro", price: "$20" };
  return (
    <ThemeScope label="Theme" themes={[{ value: "light", label: "Light" }]}>
      <Hero title="Build faster" />
      <Section id="features" title="Features">
        <FactList items={[{ term: "Latency", value: "12 ms" }]} />
        <MarketingSteps items={[{ title: "Install" }]} />
        <DeviceFrame>
          <Screenshot desktop={{ src: "/shot.png" }} alt="App" />
        </DeviceFrame>
        <PricingCard plan={plan} />
        <PricingGrid plans={[plan]} />
        <ComparisonTable caption="Plans" columns={[{ id: "pro", label: "Pro" }]} rows={[{ label: "Sync", cells: [true] }]} />
        <Cta title="Ready?" actions={<Button>Start</Button>} />
      </Section>
      <JsonLd data={{ "@type": "Organization" }} />
    </ThemeScope>
  );
}

export function DocsComponentsConsumerCheck() {
  return (
    <>
      <Callout variant="tip" title="Tip">
        Use tokens.
      </Callout>
      <DocsCardGrid>
        <DocsCard title="API" href="/docs/api" />
      </DocsCardGrid>
      <DocsSteps>
        <Step title="Install">npm install</Step>
      </DocsSteps>
    </>
  );
}

export function AiComponentsConsumerCheck() {
  return (
    <MessageScrollerProvider>
      <MessageScroller>
        <MessageScrollerViewport>
          <MessageScrollerContent>
            <MessageScrollerItem>
              <MessageGroup>
                <Message>
                  <MessageAvatar />
                  <MessageHeader />
                  <MessageContent>
                    <BubbleGroup>
                      <Bubble>
                        <BubbleContent>
                          <StreamingMarkdown>Hello</StreamingMarkdown>
                        </BubbleContent>
                        <BubbleReactions />
                      </Bubble>
                    </BubbleGroup>
                    <AttachmentGroup>
                      <Attachment>
                        <AttachmentMedia />
                        <AttachmentContent>
                          <AttachmentTitle />
                          <AttachmentDescription />
                        </AttachmentContent>
                        <AttachmentActions>
                          <AttachmentAction label="Remove" />
                        </AttachmentActions>
                        <AttachmentTrigger />
                      </Attachment>
                    </AttachmentGroup>
                    <ChainOfThought streaming={false}>
                      <ChainOfThoughtContent>
                        <ChainOfThoughtStep>Step</ChainOfThoughtStep>
                        <ChainOfThoughtThought streaming={false}>Thinking</ChainOfThoughtThought>
                        <ChainOfThoughtTool>Tool</ChainOfThoughtTool>
                      </ChainOfThoughtContent>
                    </ChainOfThought>
                    <Confirmation label="Confirm">
                      <ConfirmationRequest>Allow?</ConfirmationRequest>
                      <ConfirmationAccepted>Allowed</ConfirmationAccepted>
                      <ConfirmationRejected>Denied</ConfirmationRejected>
                      <ConfirmationActions>
                        <ConfirmationAction />
                      </ConfirmationActions>
                    </Confirmation>
                    <Context usedTokens={100} maxTokens={1000}>
                      <ContextTrigger />
                      <ContextContent>
                        <ContextContentHeader />
                        <ContextContentBody>10%</ContextContentBody>
                      </ContextContent>
                    </Context>
                    <InlineCitationLink href="https://example.com" label="Ref">
                      [1]
                    </InlineCitationLink>
                    <InlineCitationPageCard
                      href="https://example.com"
                      label="Ref"
                      site="example.com"
                      title="Example"
                      snippet="Snippet"
                    />
                    <InlineCitationCard>
                      <InlineCitationCardTrigger label="Ref">[1]</InlineCitationCardTrigger>
                      <InlineCitationCardBody title="Example">
                        <InlineCitationSource title="Example" description="Desc" />
                        <InlineCitationQuote>Quoted</InlineCitationQuote>
                      </InlineCitationCardBody>
                    </InlineCitationCard>
                    <Plan open>
                      <PlanTrigger icon={Check} title="Plan" streaming={false} />
                      <PlanContent>
                        <PlanDescription>Steps</PlanDescription>
                      </PlanContent>
                    </Plan>
                    <Queue label="Queue">
                      <QueueItem>
                        <QueueItemContent>Task</QueueItemContent>
                        <QueueItemAttachments count={1} />
                        <QueueItemActions>
                          <QueueItemAction icon={Check} label="Run" />
                        </QueueItemActions>
                      </QueueItem>
                    </Queue>
                    <Reasoning streaming={false}>
                      <ReasoningTrigger />
                      <ReasoningContent>Thought</ReasoningContent>
                    </Reasoning>
                    <Sources>
                      <SourcesTrigger count={1} />
                      <SourcesContent>
                        <Source href="https://example.com" title="Example" />
                      </SourcesContent>
                    </Sources>
                    <Suggestions label="Next">
                      <Suggestion suggestion="Try this" onClick={() => {}} />
                    </Suggestions>
                    <Task icon={Check} title="Build">
                      <TaskItem>Compiled</TaskItem>
                    </Task>
                    <ToolCall>
                      <ToolCallHeader icon={Check} title="Search" state="done" />
                      <ToolCallContent>
                        <ToolCallInput>query</ToolCallInput>
                        <ToolCallOutput>result</ToolCallOutput>
                      </ToolCallContent>
                    </ToolCall>
                  </MessageContent>
                  <MessageFooter />
                </Message>
              </MessageGroup>
            </MessageScrollerItem>
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
      <ActiveTools tools={[{ id: "web", label: "Web" }]} />
      <PastedTextChips pastes={[{ key: 1, text: "hi" }]} onChange={() => {}} onRemove={() => {}} onInsert={() => {}} />
      <DictateButton state="idle" onStart={() => {}} onStop={() => {}} />
      <ModelPicker models={[{ id: "m1", name: "Model 1" }]} value="m1" onValueChange={() => {}} />
      <AIComposer onSend={() => {}} />
    </MessageScrollerProvider>
  );
}
