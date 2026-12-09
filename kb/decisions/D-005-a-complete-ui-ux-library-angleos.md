---
type: decision
id: D-005
date: 2026-12-05
---
## D-005 · 2026-12-05 · A complete UI/UX library, `@angleos/ui`, lives here beside the brand

Owner: "yes evantually i want a complete ui/ux library we can reuse on all projects. weve made great progress on ui
and ux while working on angle-ai and refining that work into a reusable library we can use across web apps, public
facing marketing sites, docs, etc would be a huge win for brand awareness, ux, and general brand cohesiveness."

- Decision (made themeable by D-006): this repo becomes a workspace of two packages, `@angleos/brand` (D-004) and
  `@angleos/ui`: angle-ai's shadcn components (radix-nova style: Radix, Tailwind v4, CVA, lucide) refined into a
  library styled only through the brand tokens, plus marketing and docs blocks, with Storybook as its workshop and living documentation, and
  angle-ai's `kb/UI direction.md` and `kb/UI consistency rules.md` as its UX guidelines. It ships through the same
  release and vendoring pipeline as the brand package.
- Why here: the components are the brand's most visible expression; one repo keeps tokens, components and guidelines
  changing together and gives one release to every project.
- Shipped as a package, not a shadcn registry: a registry copies source into each project, which is the drift D-004
  removes. Projects that need a variant extend through props and tokens, and a missing variant goes into the library.
- Rollout: [AngleOS/design#2](https://github.com/AngleOS/design/issues/2) (Epic).
