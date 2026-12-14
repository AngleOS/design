---
name: Babel 8 with babel-plugin-react-compiler in @angleos/ui
description: "When upgrading @babel/* in packages/ui: hold @babel/core, @babel/plugin-transform-react-jsx, and @babel/preset-typescript on Babel 7 until babel-plugin-react-compiler supports Babel 8, and always upgrade all three together."
verified: 2026-12-14
source: "AngleOS/design#352 (#335, #336, #337); packages/ui/scripts/react-compiler.mjs"
---
`babel-plugin-react-compiler@1.0.0` depends on `@babel/types@^7.26.0` and does not support Babel 8: running
`packages/ui/scripts/react-compiler.mjs` with `@babel/core@8.1.7`, `@babel/plugin-transform-react-jsx@8.1.5`, and
`@babel/preset-typescript@8.1.5` drops 74 client components/hooks (83 skipped vs. 9 on Babel 7) with
`(BuildHIR::lowerAssignment) Expected object property value to be an LVal, got: AssignmentPattern`.

Never bump a single `@babel/*` package across a major alone: `@babel/plugin-transform-react-jsx@8.x` and
`@babel/preset-typescript@8.x` peer-depend on `@babel/core@^8.0.0`, which leaves `npm ls --all` failing
(`ELSPROBLEMS`) and `.angle/generators.toml`'s `npm-lock` merge generator failing (`ERESOLVE`) while `@babel/core`
remains on v7. `.github/dependabot.yml` ignores `@babel/*` `version-update:semver-major` until a Babel-8-compatible
`babel-plugin-react-compiler` ships; when migrating, remove `allowDeclareFields: true` in
`packages/ui/scripts/react-compiler.mjs` (removed in `@babel/preset-typescript@8`) and bump all three `@babel/*`
devDependencies together.
