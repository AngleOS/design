// @angleos/ui: the components, hooks, UX helpers, `cn`, and the theming contract. CSS: @angleos/ui/styles.css (the
// Tailwind layer every app imports) and a theme, @angleos/ui/themes/neutral.css or the app's own.
export { Alert, AlertDescription, AlertTitle, alertVariants } from "./components/alert.js";
export {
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
} from "./components/alert-dialog.js";
export {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "./components/avatar.js";
export { Badge, badgeVariants } from "./components/badge.js";
export {
  BottomSheet,
  BottomSheetBackRow,
  BottomSheetRow,
  SheetDragHandle,
  swipeCloseDistancePx,
  useRowFocus,
  useSwipeDown,
} from "./components/bottom-sheet.js";
export { Button, buttonVariants } from "./components/button.js";
export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./components/card.js";
export { Checkbox } from "./components/checkbox.js";
export { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./components/collapsible.js";
export { CodeBlock, type DiffSign } from "./components/code-block.js";
export { CodeLine } from "./components/code-line.js";
export {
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
  CommandPopover,
  CommandSeparator,
  CommandShortcut,
  commandFilter,
  useCommandPages,
} from "./components/command.js";
export {
  CommandPaletteGroups,
  CommandPaletteProvider,
  type PaletteCommand,
  useCommandPalette,
  usePaletteCommands,
} from "./components/command-palette.js";
export {
  Composer,
  ComposerActions,
  ComposerAttachments,
  ComposerBanner,
  type ComposerHandle,
  ComposerInput,
  type ComposerInputProps,
  type ComposerLayout,
  type ComposerProps,
  ComposerSubmit,
  type ComposerSubmitProps,
  useComposer,
} from "./components/composer.js";
export { ColorSchemeToggle } from "./components/color-scheme-toggle.js";
export { CopyButton, CopyButtonView } from "./components/copy-button.js";
export { ConfirmDialog } from "./components/confirm-dialog.js";
export {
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
} from "./components/dialog.js";
export {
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
} from "./components/dropdown-menu.js";
export { type EmptyAction, EmptyNote, EmptyState } from "./components/empty-state.js";
export {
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
  fieldVariants,
} from "./components/field.js";
export { FormActions } from "./components/form-actions.js";
export { Grid, type GridProps } from "./components/grid.js";
export { Haptic } from "./components/haptic.js";
export {
  Heading,
  type HeadingLevel,
  HeadingLevelProvider,
  type HeadingProps,
  useHeadingLevel,
} from "./components/heading.js";
export { IconAction } from "./components/icon-action.js";
export { Input, type InputPreset, type InputProps, inputPresets } from "./components/input.js";
export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "./components/input-group.js";
export {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "./components/item.js";
export type { LinkComponent } from "./marketing/types.js";
export {
  KeyboardFrame,
  KeyboardFrameBody,
  KeyboardFrameFooter,
} from "./components/keyboard-frame.js";
export { Label } from "./components/label.js";
export {
  Page,
  PageColumn,
  type PageLayout,
  type PageProps,
  type PageWidth,
  pageWidths,
} from "./components/page.js";
export { type Back, BackLink, PageHeader } from "./components/page-header.js";
export {
  PageSidebarTrigger,
  PageSidebarTriggers,
  sidebarRoom,
  useSidebarRoom,
  WithSidebarTrigger,
} from "./components/page-sidebar-trigger.js";
export {
  GridSkeleton,
  ListSkeleton,
  type ListVariant,
  PageSkeleton,
  SectionSkeleton,
  SettingsSkeleton,
  TableSkeleton,
  TranscriptSkeleton,
} from "./components/page-skeletons.js";
export { PageTransition } from "./components/page-transition.js";
export {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "./components/native-select.js";
export {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./components/popover.js";
export { Progress } from "./components/progress.js";
export { RadioGroup, RadioGroupItem } from "./components/radio-group.js";
export {
  RadioGroupFieldSet,
  type RadioGroupFieldSetLayout,
  type RadioGroupFieldSetProps,
  type RadioGroupOption,
} from "./components/radio-group-fieldset.js";
export { ResponsiveDialog } from "./components/responsive-dialog.js";
export { SearchInput } from "./components/search-input.js";
export { SectionCard, type SectionCardProps } from "./components/section-card.js";
export { GroupLabel, SectionHeader } from "./components/section-header.js";
export {
  AreaHeader,
  currentPage,
  type NavFooterLink,
  SectionFrame,
  SectionNav,
} from "./components/section-nav.js";
export { type Segment, SegmentedControl } from "./components/segmented-control.js";
export { Separator, type SeparatorProps, type SeparatorVariant } from "./components/separator.js";
export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./components/sheet.js";
export {
  type SectionGroup,
  type SectionPage,
  type Shell,
  ShellProvider,
  useShell,
  useShellLink,
} from "./components/shell.js";
export {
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
  useSidebar,
} from "./components/sidebar.js";
export { Skeleton } from "./components/skeleton.js";
export { Spinner } from "./components/spinner.js";
export {
  type FlexProps,
  HStack,
  type LayoutProps,
  Spacer,
  Stack,
  type StackProps,
  VStack,
  type VStackProps,
  Wrap,
} from "./components/stack.js";
export { StateTitle } from "./components/state-title.js";
export { PlanBadge, type Status, StatusBadge } from "./components/status-badge.js";
export { Switch } from "./components/switch.js";
export {
  type TableHeaderAlign,
  type TableHeaderColumn,
  type TableHeaderColumnInput,
  TableHeaderRow,
  type TableHeaderRowProps,
} from "./components/table-header-row.js";
export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants } from "./components/tabs.js";
export {
  Text,
  type TextElement,
  type TextProps,
  type TextTone,
  type TextVariant,
  textVariants,
} from "./components/text.js";
export { Textarea } from "./components/textarea.js";
export {
  type Toast,
  type ToastAction,
  Toaster,
  type ToasterProps,
  type ToastOptions,
  type ToastPromiseOptions,
  type ToastType,
  toast,
} from "./components/toast.js";
export { Toggle, toggleVariants } from "./components/toggle.js";
export { ToggleGroup, ToggleGroupItem } from "./components/toggle-group.js";
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./components/tooltip.js";
export { useCopy, writeText } from "./components/use-copy.js";
export { VisibleViewport } from "./components/visible-viewport.js";
export { useActionTransition } from "./hooks/use-action-transition.js";
export { useBackCloses } from "./hooks/use-back-closes.js";
export { pointerIsCoarse, useCoarsePointer } from "./hooks/use-coarse-pointer.js";
export { HapticsProvider, type HapticsProviderProps, useHaptics } from "./hooks/use-haptics.js";
export { useHydrated } from "./hooks/use-hydrated.js";
export { useKeyboard, useKeyboardEngine } from "./hooks/use-keyboard.js";
export { LONG_PRESS_MS, useLongPress } from "./hooks/use-long-press.js";
export { useMainColumnAtLeast } from "./hooks/use-main-column.js";
export {
  useIsMobile,
  useIsMobileFromFirstRender,
  useIsMobileOnceMounted,
  useIsPhone,
  useIsShort,
  useIsWide,
} from "./hooks/use-mobile.js";
export { useColorScheme } from "./hooks/use-color-scheme.js";
export { usePollWhileVisible } from "./hooks/use-poll-while-visible.js";
export { prefersReducedMotion, useReducedMotion } from "./hooks/use-reduced-motion.js";
export { useReturnFocus } from "./hooks/use-return-focus.js";
export { type SaveState, type Saving, useSave } from "./hooks/use-save.js";
export { useScrollEdges } from "./hooks/use-scroll-edges.js";
export type { SheetDetent } from "./hooks/use-sheet-drag.js";
export { useSidebarPeek } from "./hooks/use-sidebar-peek.js";
export { useSidebarResize } from "./hooks/use-sidebar-resize.js";
export { useSidebarSwipe } from "./hooks/use-sidebar-swipe.js";
export { useUnsavedChanges } from "./hooks/use-unsaved-changes.js";
export { useVisibleHeight } from "./hooks/use-visible-height.js";
export { useWrapLines } from "./hooks/use-wrap-lines.js";
export {
  COLOR_SCHEME_STORAGE_KEY,
  type ColorScheme,
  type ColorSchemeDefault,
  colorSchemeScript,
} from "./lib/color-scheme.js";
export {
  type HapticEffect,
  type HapticMode,
  type HapticsLevel,
  hapticPatterns,
} from "./lib/haptics.js";
export { grammarName, highlight, type Token } from "./lib/highlight.js";
export { MAIN_COLUMN_ID } from "./lib/main-column.js";
export {
  type PressKind,
  pressControl,
  pressHaptic,
  pressHasHaptic,
  pressRow,
} from "./lib/press.js";
export {
  type NavigationLike,
  type PageTransitionDirection,
  pageTransitionDirection,
  pageTransitionTypes,
  startPageTransition,
} from "./lib/page-transition.js";
export { focusAfterRow, useFocusAfterRow } from "./lib/row-focus.js";
export type {
  Align,
  BoxProps,
  Columns,
  Direction,
  Justify,
  JustifyItems,
  LayoutElement,
} from "./lib/layout-classes.js";
export {
  isTextEntry,
  KEYBOARD_SLACK_PX,
  type KeyboardState,
  keyboardLayout,
  keyboardSnapshot,
  startKeyboard,
  subscribeKeyboard,
} from "./lib/keyboard.js";
export {
  type EmptyStateProps,
  type GridOwnProps,
  type HeadingOwnProps,
  type PageOwnProps,
  pageMaxWidths,
  type SectionCardOwnProps,
  type StackOwnProps,
  type TextOwnProps,
} from "./layout-props.js";
export {
  clampSidebarWidth,
  maxSidebarWidth,
  SIDEBAR_COOKIE_NAME,
  SIDEBAR_WIDTH_REM,
  SIDEBAR_WIDTH_STORAGE_KEY,
  type SidebarDefault,
  saveSidebarWidth,
  showSidebarWidth,
  sidebarDefaultFromCookie,
  sidebarWidthCss,
  sidebarWidthScript,
  storedSidebarWidth,
} from "./lib/sidebar.js";
export { type Breakpoint, breakpoints, type Responsive, type Space, space } from "./lib/space.js";
export {
  DEFAULT_ERROR_MESSAGE,
  type FormatUserErrorOptions,
  LOCAL_SERVICE_UNREACHABLE_MESSAGE,
  OFFLINE_MESSAGE,
  formatUserError,
  isNetworkError,
} from "./lib/user-error.js";
export { cn } from "./lib/utils.js";
export { SMALLEST_KEYBOARD_PX, type VisibleLayout, visibleLayout } from "./lib/visible-layout.js";
export {
  type DarkTheme,
  type Theme,
  type ThemeColor,
  type ThemeToken,
  themeColors,
  themeTokens,
} from "./theme.js";
