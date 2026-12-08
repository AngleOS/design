---
name: rclone-env-vars-are-flags
description: rclone reads every RCLONE_<FLAG> environment variable as that flag, so never name your own variables RCLONE_*
---

rclone maps any `RCLONE_<NAME>` environment variable to its `--<name>` flag. A workflow `env:` of
`RCLONE_VERSION: v1.76.0` (meant only for the download URL) made every `rclone copy` fail with
`Invalid value when setting --version from environment variable RCLONE_VERSION` (design#60). Keep `RCLONE_*` for rclone
itself (`RCLONE_CONFIG_<REMOTE>_<KEY>`, real flags); name your own variables otherwise (`.github/workflows/cdn.yml`
uses `PIN_RCLONE_VERSION`). Check locally: `RCLONE_VERSION=x rclone version` reproduces it.
