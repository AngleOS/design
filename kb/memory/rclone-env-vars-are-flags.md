---
name: rclone-env-vars-are-flags
description: "When setting env vars alongside rclone: rclone reads every RCLONE_<FLAG> as a flag, so never name custom vars RCLONE_*."
verified: 2026-12-14
source: "AngleOS/design#62 (AngleOS/design#60); recall 327b1821:25; .github/workflows/cdn.yml, .github/workflows/publish-client-brand.yml"
---

rclone maps any `RCLONE_<NAME>` environment variable to its `--<name>` flag. A workflow `env:` of
`RCLONE_VERSION: v1.76.0` (meant only for the download URL) made every `rclone copy` fail with
`Invalid value when setting --version from environment variable RCLONE_VERSION` (design#60). Keep `RCLONE_*` for rclone
itself (`RCLONE_CONFIG_<REMOTE>_<KEY>`, real flags); name your own variables otherwise (`.github/workflows/cdn.yml` and
`.github/workflows/publish-client-brand.yml` use `PIN_RCLONE_VERSION`). Check locally: `RCLONE_VERSION=x rclone version`
reproduces it.
