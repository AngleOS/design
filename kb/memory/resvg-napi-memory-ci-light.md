---
name: Resvg N-API memory accumulation in brand build on ci-light
description: "When changing packages/brand/src/build.mjs or formats.mjs: use pngAsync so @resvg/resvg-js native pixmaps are finalized between renders instead of OOM-killing ci-light's 1 GiB container."
verified: 2026-12-07
source: "AngleOS/design#26; packages/brand/src/formats.mjs, packages/brand/src/build.mjs"
---
`@resvg/resvg-js` allocates Rust font databases and raw RGBA pixmaps (~59 MB per 5K wallpaper) behind N-API wrappers without reporting external memory to V8, and Node runs N-API finalizers on the event loop. A synchronous loop calling `png()` across all ~130 assets in `packages/brand/src/build.mjs` never collects or yields, climbing to ~809 MB RSS and OOM-killing (exit code 137) inside `ci-light`'s 1 GiB container alongside the runner process.

Keep `build.mjs` rendering sequentially through `pngAsync()` in `packages/brand/src/formats.mjs`, which triggers V8 GC and yields one `setImmediate` turn per render so peak RSS stays around ~200 MB.
