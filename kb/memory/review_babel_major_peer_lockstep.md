---
name: review_babel_major_peer_lockstep
description: Never upgrade a single @babel/* package across a major version alone; upgrade @babel/core and its plugins/presets together and verify npm ls and lockfile regeneration
---

Never land a standalone semver-major bump for `@babel/core`, `@babel/preset-typescript`, or `@babel/plugin-transform-react-jsx` (for example from a split Dependabot major PR). Either upgrade the entire `@babel/*` stack together in one PR (updating Babel options such as removed `allowDeclareFields` and checking peer compatibility with `react-native` Metro and `babel-plugin-react-compiler`), or hold `@babel/*` majors together in `.github/dependabot.yml`.

## Why

Dependabot splits major bumps across separate PRs and bypasses peer resolution when writing `package-lock.json`. Merging one Babel 8 package against Babel 7 peers either crashes `packages/ui/scripts/react-compiler.mjs` at build time (`BABEL_VERSION_UNSUPPORTED` / removed `allowDeclareFields`) or leaves an invalid peer graph that fails `npm ls --all` and breaks `.angle/generators.toml`'s lockfile merge generator with `ERESOLVE`.

## Check before pushing

1. Run `npm ls --all` (or `npm ls @babel/core`) and confirm zero `ELSPROBLEMS` / invalid peer warnings.
2. Run the repo's `.angle/generators.toml` lockfile command (`npm install --package-lock-only --ignore-scripts --no-audit --no-fund`) and `npm run build -w @angleos/ui` to confirm clean resolution and compilation.

## Evidence

- 2026-12-13 https://github.com/AngleOS/design/pull/337#pullrequestreview-6319517309 — isolated `@babel/preset-typescript@8` failed on removed `allowDeclareFields` and `ERESOLVE` against `@babel/core@7`
- 2026-12-13 https://github.com/AngleOS/design/pull/336#pullrequestreview-6319517702 — isolated `@babel/core@8` crashed `react-compiler.mjs` with `BABEL_VERSION_UNSUPPORTED` against `@babel/preset-typescript@7`
- 2026-12-13 https://github.com/AngleOS/design/pull/335#pullrequestreview-6319523661 — isolated `@babel/plugin-transform-react-jsx@8` broke `npm ls` and the `npm-lock` merge generator (`ERESOLVE`) against `@babel/core@7`
