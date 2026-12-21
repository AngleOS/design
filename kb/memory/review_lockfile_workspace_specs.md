---
name: review_lockfile_workspace_specs
description: "After a dependency bump or lockfile merge: regenerate package-lock.json so each workspace entry's specs and version match its package.json exactly."
verified: 2026-12-20
source: "AngleOS/design#405 (#355, #390, #404)"
---

After any change to a workspace's dependencies (a Dependabot group bump, a manual pin, a merge of `origin/master`), regenerate the lockfile at the root with `npm install --package-lock-only --ignore-scripts --no-audit --no-fund` and confirm that every `packages["packages/<name>"]` entry in `package-lock.json` records the same `version` and the same dependency specs as `packages/<name>/package.json`. An exact pin (`"6.11.21"`) stays exact in the lockfile, never `"^6.11.21"`. Never hand-patch individual lockfile entries.

## Why

Dependabot's npm updater rewrites pinned workspace specs in the lockfile as caret ranges (`vite` `8.4.4` → `^8.4.4`, `@react-email/ui` `6.11.21` → `^6.11.21`), and a hand-patched lockfile after a merge kept a stale `packages/seo` `version`. `npm ci` still passes because the resolved node matches, so CI stays green while the lockfile disagrees with the manifests, and the next regeneration produces an unrelated diff.

## Check before pushing

1. Run this from the root; it must print nothing:

   ```sh
   node -e 'const l=require("./package-lock.json"),fs=require("fs");for(const[k,v]of Object.entries(l.packages)){if(!/^packages\/[^/]+$/.test(k))continue;const p=JSON.parse(fs.readFileSync(k+"/package.json"));if(p.version!==v.version)console.log(k,"version",p.version,v.version);for(const f of["dependencies","devDependencies","peerDependencies","optionalDependencies"])for(const[d,s]of Object.entries(p[f]||{}))if((v[f]||{})[d]!==s)console.log(k,f,d,s,(v[f]||{})[d])}'
   ```

2. If it prints a line, regenerate with `npm install --package-lock-only` rather than editing the entry.

## Evidence

- 2026-12-20 https://github.com/AngleOS/design/pull/404#pullrequestreview-6429963093 — Dependabot left `packages/email` `@react-email/ui` as `^6.11.21` against a `6.11.21` pin
- 2026-12-19 https://github.com/AngleOS/design/pull/390#pullrequestreview-6420837968 — hand-patched lockfile after a master merge reverted `packages/seo` `version` to the pre-release value
- 2026-12-18 https://github.com/AngleOS/design/pull/390#pullrequestreview-6419945280 — Dependabot left `packages/ui` `vite` as `^8.4.4` against an `8.4.4` pin
- 2026-12-14 https://github.com/AngleOS/design/pull/355#pullrequestreview-6326379196 — Dependabot left `packages/email` `@react-email/ui` as `^6.11.20` against a `6.11.20` pin
