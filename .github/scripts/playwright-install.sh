#!/usr/bin/env bash
# Install Playwright browsers in CI with a per-repo/distro shared cache and browser GC disabled.
#
# Self-hosted runners share PLAYWRIGHT_BROWSERS_PATH (e.g. /cache/ms-playwright) across ephemeral containers, repos,
# and branches. Calling `playwright install` directly against that shared directory causes two failures:
#   1. Playwright names browser directories by revision alone (e.g. chromium_headless_shell-1259, webkit-2388), so two
#      distros' builds collide on the same directory (AngleOS/angle-ai#5981).
#   2. `playwright install` runs browser GC over PLAYWRIGHT_BROWSERS_PATH and deletes every revision its own package
#      doesn't list, purging browsers out from under concurrent jobs on another Playwright version (AngleOS/angle-ai#6674,
#      AngleOS/design#370).
#
# When PLAYWRIGHT_BROWSERS_PATH is set (and not "0"), this helper scopes it to `<base>/<repo>/<ID><VERSION_ID>`
# (idempotently, stripping trailing slashes), exports it via GITHUB_ENV, and runs `playwright install` with
# `PLAYWRIGHT_SKIP_BROWSER_GC=1`.
#
# Environment overrides:
#   CI_PLAYWRIGHT_REPO       Repo directory slug under PLAYWRIGHT_BROWSERS_PATH (default: GITHUB_REPOSITORY basename, else "design").
#   CI_PLAYWRIGHT_OS_RELEASE Path to os-release file used for distro detection (default: /etc/os-release; override in tests).
#
# Usage:
#   .github/scripts/playwright-install.sh --print-path
#   .github/scripts/playwright-install.sh [--yes] <playwright-install-args...>
set -euo pipefail

usage() {
  echo "usage: $0 --print-path | [--yes] <playwright-install-args...>" >&2
  exit 2
}

print_path=false
npx_yes=false

while [ "$#" -gt 0 ]; do
  case "$1" in
    --print-path)
      print_path=true
      shift
      ;;
    --yes)
      npx_yes=true
      shift
      ;;
    --)
      shift
      break
      ;;
    *)
      break
      ;;
  esac
done

if [ "$print_path" = true ]; then
  if [ "$npx_yes" = true ] || [ "$#" -gt 0 ]; then
    echo "playwright-install: --print-path takes no other arguments" >&2
    exit 2
  fi
elif [ "$#" -eq 0 ]; then
  usage
fi

if [ -n "${CI_PLAYWRIGHT_REPO+x}" ] && [ -n "$CI_PLAYWRIGHT_REPO" ]; then
  repo="$CI_PLAYWRIGHT_REPO"
elif [ -n "${GITHUB_REPOSITORY:-}" ]; then
  repo="${GITHUB_REPOSITORY##*/}"
else
  repo="design"
fi

if [[ ! "$repo" =~ ^[A-Za-z0-9._-]+$ ]] || [ "$repo" = "." ] || [ "$repo" = ".." ]; then
  echo "playwright-install: invalid repo slug: '$repo'" >&2
  exit 2
fi

os_release=${CI_PLAYWRIGHT_OS_RELEASE:-/etc/os-release}
scoped=""
if [ -n "${PLAYWRIGHT_BROWSERS_PATH:-}" ] && [ "$PLAYWRIGHT_BROWSERS_PATH" != "0" ]; then
  base="$PLAYWRIGHT_BROWSERS_PATH"
  while [ "${#base}" -gt 1 ] && [ "${base%/}" != "$base" ]; do
    base="${base%/}"
  done
  if [ -r "$os_release" ]; then
    distro=$(. "$os_release" && echo "${ID:-linux}${VERSION_ID:-}")
    case "$base" in
      "$repo"/"$distro"|*/"$repo"/"$distro") scoped="$base" ;;
      /) scoped="/$repo/$distro" ;;
      *) scoped="$base/$repo/$distro" ;;
    esac
  else
    scoped="$base"
  fi
fi

if [ "$print_path" = true ]; then
  [ -n "$scoped" ] && printf '%s\n' "$scoped"
  exit 0
fi

if [ -n "$scoped" ]; then
  export PLAYWRIGHT_BROWSERS_PATH="$scoped"
  if [ -n "${GITHUB_ENV:-}" ]; then
    echo "PLAYWRIGHT_BROWSERS_PATH=$PLAYWRIGHT_BROWSERS_PATH" >> "$GITHUB_ENV"
  fi
  echo "playwright-install: browsers in $PLAYWRIGHT_BROWSERS_PATH"
fi

if [ "$npx_yes" = true ]; then
  PLAYWRIGHT_SKIP_BROWSER_GC=1 npx --yes playwright install "$@"
else
  PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install "$@"
fi
