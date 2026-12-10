# Change files

A PR that changes `@angleos/brand` or `@angleos/ui` adds one file here, named for its branch
(`.changes/agent-issue-153.md` for `agent/issue-153`), and never edits `version` in the package's `package.json`.
The release job on master numbers the version when the PR merges (design#153).

```
ui: minor

Input presets for autofill: email, one-time-code, passwords, tel, name and address.
```

- One `<package>: <level>` line for each package the PR changes. The package is the folder name (`brand`, `ui`) or
  the package name (`@angleos/ui`).
- The level is `patch` for a fix, `minor` for a feature, `major` for a breaking change, such as a removed or renamed
  export.
- A blank line, then the summary the GitHub Release lists. One line is best.

On master, each package is bumped once above its last `<package>-v*` tag, by the largest level among the change files
added since that tag, and the commit is tagged with the new version. A file here after its release does nothing more,
and any PR may delete it.

CI's `repo` job fails a PR that changes a package's shipped files with no change file for that package, that edits
`version`, or whose change file doesn't parse. Changes to a package's tests, stories, devDependencies or existing
dependency ranges need no change file.
