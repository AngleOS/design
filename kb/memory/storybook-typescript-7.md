---
name: Storybook with TypeScript 7 in the workspace
description: Storybook reads props through TypeScript's compiler API, which TS 7 lacks; keep TS 6 as the root `typescript` package and TS 7 as `@typescript/native`.
---
Storybook (11) warns "found TypeScript 7.0.2 as the `typescript` package" and Controls show no props. Its fix: in
devDependencies, `"@typescript/native": "npm:typescript@7.0.2"` (gives `tsc`) and
`"typescript": "npm:@typescript/typescript6@6.0.2"` (the compiler API). In this npm workspace they must be in the
**root** package.json: Storybook resolves `typescript` from the hoisted `node_modules/@storybook/*`, so a TS 6 alias
inside `packages/ui` alone is never found. Check with `npm ls typescript` (every entry the TS 6 alias).
