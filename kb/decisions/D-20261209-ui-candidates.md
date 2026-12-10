---
type: decision
id: D-20261209-ui-candidates
date: 2026-12-09
---
## D-20261209-ui-candidates · UI candidates: React Doctor's repeated JSX, ranked against `@angleos/ui`

**Decision.** What to build into `@angleos/ui` next is read from React Doctor, not guessed: `angleos-ui candidates`
(`@angleos/ui/checks`) takes a `react-doctor --json` report and ranks its `duplicate-jsx-subtree` families by the lines
one shared component saves (lines × (copies − 1)). Each family is either **provided** (a recipe says an `@angleos/ui`
component already draws it: use that) or **new** (a proposed name and the props its copies differ in). Complex
components (`no-high-complexity-react-function`) with raw or repeated markup inside are listed to split. A weekly hub
chore runs it on angle-ai's apps and keeps the top 10 in one rolling "ui candidates" issue.

Choices made in building it ([design#89](https://github.com/AngleOS/design/issues/89), Part B):

- A family is kept with **6+ nodes** in 3+ copies or in 2+ files. The issue suggested ~12 nodes; on angle-ai `apps/web`
  (master, 2026-12-09) all four families React Doctor found were 6 to 8 nodes, so 12 would keep none. 6 is React
  Doctor's own floor; `--min-nodes` raises it.
- The recipes, first match wins: `ConfirmDialog` (an alert dialog's cancel and confirm actions), `Card` (a raw
  bordered `bg-card` box), `Field` (a label and a control, no `Field` already), `PageHeader` (a row of a heading and an
  action, with an `h1`), `SectionHeader` (the same row without one). A test fails when a recipe names something
  `@angleos/ui` doesn't export. Add a recipe when a weekly report shows a family a component already covers.
- React Native (owner, 2026-12-08: "flag repeated RN JSX in mobile as candidates for native components"): a family
  whose file imports `react-native` is `native`, and only recipes for the native build (design#78), checked against
  what it exports, can name it. `SectionCard` is the first: a `View` with a card's style, titled by its first `Text`,
  the shape of angle-ai mobile's settings cards. React Native has no class names, so the style's source (`styles.card`)
  stands in for `bg-card`. New native families get their own list, since building one means a web component of the
  same name too.
- Complexity over 15 (cyclomatic or cognitive), only when there is markup to move: a complex component that renders
  only the app's own components has nothing for `@angleos/ui`.
- React Doctor runs as a CLI with `--no-score --no-telemetry`, never imported, per the owner's 2026-12-08 decision on
  its licence (angle-ai#6338). The tool reads its report; it never runs it.

**Why.** Coverage says how much isn't `@angleos/ui`; it doesn't say which component would remove the most of it. The
copies React Doctor already finds are that list, once each is told apart into "use what exists" and "build this".

**Alternatives.** Our own clone detector (rejected: React Doctor already does it, and angle-ai runs it); ranking by
copies alone (rejected: three 4-line copies matter less than two 30-line ones); failing CI on a family (rejected: a
candidate is a suggestion, not a regression).
