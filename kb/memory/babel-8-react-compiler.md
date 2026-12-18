---
name: Babel 8 with babel-plugin-react-compiler in @angleos/ui
description: "When upgrading @babel/* in packages/ui: hold @babel/core, @babel/plugin-transform-react-jsx, and @babel/preset-typescript on Babel 7 until babel-plugin-react-compiler supports Babel 8, and always upgrade all three together."
verified: 2026-12-14
source: "AngleOS/design#353 (AngleOS/design#352), AngleOS/design#351 (#335, #336, #337); packages/ui/scripts/react-compiler.mjs, .github/dependabot.yml"
---
`babel-plugin-react-compiler@1.0.0` depends on `@babel/types@^7.26.0` and does not support Babel 8: running
`packages/ui/scripts/react-compiler.mjs` with `@babel/core@8.1.7`, `@babel/plugin-transform-react-jsx@8.1.5`, and
`@babel/preset-typescript@8.1.5` drops 74 client components/hooks (83 skipped vs. 9 on Babel 7) with
`(BuildHIR::lowerAssignment) Expected object property value to be an LVal, got: AssignmentPattern`.

Never bump a single `@babel/*` package across a major alone (for example from a split Dependabot PR, which bypasses
peer resolution when writing `package-lock.json`):
- Isolated `@babel/core@8` crashes `packages/ui/scripts/react-compiler.mjs` with `BABEL_VERSION_UNSUPPORTED` against
  `@babel/preset-typescript@7` (`#336`).
- Isolated `@babel/preset-typescript@8` fails on removed `allowDeclareFields` and `ERESOLVE` against `@babel/core@7`
  (`#337`).
- Isolated `@babel/plugin-transform-react-jsx@8` peer-depends on `@babel/core@^8.0.0`, leaving `npm ls --all` failing
  (`ELSPROBLEMS`) and `.angle/generators.toml`'s `npm-lock` merge generator failing (`ERESOLVE`) while `@babel/core`
  remains on v7 (`#335`).

`.github/dependabot.yml` ignores `@babel/*` `version-update:semver-major` until a Babel-8-compatible
`babel-plugin-react-compiler` ships. When migrating, check `react-native` / Metro `@babel/*` peer compatibility, remove
`allowDeclareFields: true` in `packages/ui/scripts/react-compiler.mjs` (removed in `@babel/preset-typescript@8`), bump
all three `@babel/*` devDependencies together, and verify with:
1. `npm ls --all` (zero `ELSPROBLEMS` / invalid peer warnings)
2. `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` (`.angle/generators.toml`'s `npm-lock` command)
3. `npm run build -w @angleos/ui`
