---
name: Storybook with TypeScript 7 in the workspace
description: "When changing TypeScript or Storybook in the workspace: Storybook 11 needs TS 6 as root `typescript` (compiler API) alongside TS 7 as `@typescript/native`."
verified: 2026-12-07
source: "AngleOS/design#14 (AngleOS/design#3); recall 2cb7c05b:80, 2cb7c05b:84; package.json"
---
Storybook (11) warns "found TypeScript 7.0.2 as the `typescript` package" and Controls show no props. Its fix: in
devDependencies, `"@typescript/native": "npm:typescript@7.0.2"` (gives `tsc`) and
`"typescript": "npm:@typescript/typescript6@6.0.2"` (the compiler API). In this npm workspace they must be in the
**root** package.json: Storybook resolves `typescript` from the hoisted `node_modules/@storybook/*`, so a TS 6 alias
inside `packages/ui` alone is never found. Check with `npm ls typescript` (every entry the TS 6 alias).
