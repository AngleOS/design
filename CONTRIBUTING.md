# Contributing

Read [`AGENTS.md`](AGENTS.md) for how this repo works: the brand's sources, what's generated, and the tests a change
needs. Writing UI? Read `packages/brand/dist/DESIGN.md` first.

## Changing a package

Use a Conventional Commit PR title (`fix(ui): …`, `feat(brand): …`, or `feat(ui)!: …` for a breaking change), and
never edit `version` in a package's `package.json` or `.release-please-manifest.json`.

`release-please` reads merged squash titles on `master` and maintains one release PR that updates `version`,
`CHANGELOG.md`, workspace sibling ranges, and `package-lock.json`. Tooling/CI PRs that only touch non-shipped files
(including `packages/*/README.md` or `devDependencies`-only `package.json` edits) must use `chore:`/`ci:` (not
`feat:`/`fix:`), and removing any shipped file or `exports` entry requires `!` (or a `BREAKING CHANGE:` footer). The
README's [Release](README.md#release) section has the full flow. CI's `repo` job enforces these rules on every PR.
