---
name: review_checker_regex_variants
description: "When a lint, guard or checker matches text with a regex: test it against the variants the real tool accepts and the near-misses it rejects."
verified: 2026-12-20
source: "AngleOS/design#405 (#363, #368, #372); AngleOS/projects#2094"
---

When a lint, workflow guard or release check decides by regex (`scripts/lint-*.mjs`, `scripts/release.mjs`, `tests/*.test.mjs` hygiene guards), match what the real tool or spec accepts, not the one spelling in front of you, and test both sides:

- Positive cases for every form the tool accepts: version-pinned invocations (`npx playwright@1.66.0 install`, `playwright-core install`), alternative spellings, multi-line forms.
- Negative cases for near-misses the tool rejects: an indented `BREAKING CHANGE:` footer (release-please reads it only at column 0), `Do not forget to …` against a negation exemption.
- No nested quantifiers (`(?:[ \t]+|…)*`): they backtrack exponentially on long whitespace runs. Give each run of whitespace one quantifier.
- Assert the guard actually scanned something (e.g. the file list it walks is non-empty), so a broken glob can't pass silently.

## Why

A checker that is looser or stricter than the tool it stands in for passes bad input (an indented footer satisfies the guard but triggers no major release) or misses the very call it exists to forbid, and CI stays green. A catastrophic-backtracking regex hangs the lint on a padded table cell.

## Check before pushing

1. For each regex you add or change, list the tool's accepted forms (its docs or source) and add one test case per form and one per near-miss.
2. Run the regex against a 10,000-character run of spaces or tabs followed by a non-match and confirm it returns at once.

Prevention: https://github.com/AngleOS/projects/issues/2094

## Evidence

- 2026-12-14 https://github.com/AngleOS/design/pull/372#pullrequestreview-6330240705 — `playwright install` guard regex missed `npx playwright@1.66.0 install` and never asserted it scanned any workflow
- 2026-12-14 https://github.com/AngleOS/design/pull/368#pullrequestreview-6329389406 — `BREAKING_FOOTER` accepted an indented footer that release-please ignores
- 2026-12-14 https://github.com/AngleOS/design/pull/363#pullrequestreview-6328361737 — `lint-readmes` regex nested `+` inside `*` (exponential backtracking) and its negation branch exempted `Do not forget to bump version`
