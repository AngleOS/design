# Contributing

Read [`AGENTS.md`](AGENTS.md) for how this repo works: the brand's sources, what's generated, and the tests a change
needs. Writing UI? Read `packages/brand/dist/DESIGN.md` first.

## Changing a package

Add a change file, `.changes/<your-branch>.md`, and never edit `version` in a package's `package.json`:

```
ui: minor

What changed, in one line, for the release note.
```

The release job numbers the version when your PR merges. [`.changes/README.md`](.changes/README.md) has the format,
and the README's [Release](README.md#release) section has the rest of the flow. CI's `repo` job fails a PR that
changes a package's source without a change file, and its message shows the file to add.
