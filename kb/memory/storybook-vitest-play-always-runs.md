---
name: Storybook's Vitest plugin always runs a story's play function
description: "When running stories as tests without their play function (a second theme, a smoke pass): storybookTest can't skip play; render the stories yourself with composeStories in a single test file."
verified: 2026-12-07
source: "AngleOS/design#38; packages/ui/vitest.config.ts, packages/ui/.storybook/colour-contrast.test.tsx"
---
`@storybook/addon-vitest`'s `storybookTest` plugin (Storybook 11) turns each story into a test that calls `composedStory.run()`, and `run()` always runs `play`: there is no tag, global or parameter to skip it, and a Vite transform that deletes `play` from the stories file's exports doesn't reach the copy the plugin composes (a `throw` left in a play still failed every instance). So a pass without play functions can't be a `storybookTest` instance. `packages/ui` renders every story itself instead (`import.meta.glob` + `composeStories` with `initialGlobals` from the instance's `provide`, `@testing-library/react`, `axe-core` limited by `runOnly`). Keep it to one file: Vitest browser mode's per-file setup (~0.4 s a file) is most of the cost, which is why 9 themes × 129 stories run in ~28 s as one file each, against ~28 s for one theme as 68 story files.
