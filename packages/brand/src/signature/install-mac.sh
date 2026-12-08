#!/bin/bash
# Installs Angle's email signature into Apple Mail on this Mac (macOS 12 and later).
#
#   curl -fsSL https://cdn.anglehq.net/brand/signature/install-mac.sh | bash -s -- <config>
#   curl -fsSL https://cdn.anglehq.net/brand/signature/install-mac.sh | bash -s -- --uninstall [<config>]
#
# <config> is the base64url JSON the signature page (https://cdn.anglehq.net/brand/signature/index.html) builds from
# what you type: {"name", "title", "email", "phones": [{"label", "number"}], "logo"}, or with "html" (and "text")
# already rendered.
# Nothing is sent anywhere: the signature is rendered here, by the same renderer as the page (lib/signature.js, run
# with JavaScript for Automation).
#
# It quits Mail, backs up its signatures to ~/Library/Application Support/Angle/Signature backups/, writes the
# signature as a .mailsignature file in Mail's store (and in the iCloud copy when Mail syncs signatures), lists it in
# AllSignatures.plist, attaches it to the account whose address is the config's email in AccountsMap.plist, locks
# the file (chflags uchg) so Mail doesn't rewrite it, and reopens Mail. Running it again updates the signature in
# place. Terminal needs Full Disk Access for ~/Library/Mail; it says how to grant it when it's missing.
#
# Generated from packages/brand/src/signature/ in AngleOS/design by `npm run build`: never edit the built copy.
set -euo pipefail

say() { printf '%s\n' "$*"; }
die() { printf 'Angle signature: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Install Angle's email signature into Apple Mail.

  install-mac.sh <config>                 install or update the signature from the signature page's config
  install-mac.sh --uninstall [<config>]   remove it (one address with a config, every Angle signature without)

Get the command, with your config in it, from https://cdn.anglehq.net/brand/signature/index.html
EOF
}

# The Command Line Tools' python3 (macOS's /usr/bin/python3 asks to install them when they're missing), or another.
find_python() {
  local p
  for p in python3 /opt/homebrew/bin/python3 /usr/local/bin/python3; do
    p=$(command -v "$p" 2>/dev/null) || continue
    if [ "$p" = /usr/bin/python3 ] && [ -x /usr/bin/xcode-select ] && ! /usr/bin/xcode-select -p >/dev/null 2>&1; then
      continue
    fi
    printf '%s\n' "$p"
    return 0
  done
  return 1
}

mail_running() { pgrep -xq Mail </dev/null; }

quit_mail() {
  mail_running || return 0
  say "Quitting Mail..."
  osascript -e 'if application "Mail" is running then tell application "Mail" to quit' </dev/null >/dev/null 2>&1 || true
  local i
  for i in $(seq 1 40); do
    mail_running || return 0
    sleep 0.5
  done
  die "Mail didn't quit (an unsent message may be asking to be saved). Quit Mail yourself, then run this again."
}

main() {
  local mode=install config=""
  case "${1:-}" in
    -h|--help) usage; return 0 ;;
    --uninstall) mode=uninstall; config="${2:-}" ;;
    "") usage >&2; return 2 ;;
    *) config="$1" ;;
  esac

  local py
  py=$(find_python) || die "python3 is missing. Install Apple's Command Line Tools (run: xcode-select --install), then run this again."

  # Global, not local: the EXIT trap runs after main returns.
  work=$(mktemp -d "${TMPDIR:-/tmp}/angle-signature.XXXXXX")
  trap 'rm -rf "$work"' EXIT
  cat >"$work/mail_signature.py" <<'ANGLE_PY_EOF'
@@MAIL_SIGNATURE_PY@@
ANGLE_PY_EOF
  cat >"$work/render.js" <<'ANGLE_JS_EOF'
@@RENDERER_JS@@
function run(argv) { return JSON.stringify(renderSignature(JSON.parse(argv[0]))); }
ANGLE_JS_EOF

  local status=0
  if [ -n "$config" ]; then
    "$py" "$work/mail_signature.py" decode "$config" "$work" </dev/null || exit $?
    if [ "$mode" = install ] && [ ! -f "$work/rendered.json" ]; then
      osascript -l JavaScript "$work/render.js" "$(cat "$work/config.json")" </dev/null >"$work/rendered.json" \
        || die "couldn't render the signature."
    fi
  fi

  "$py" "$work/mail_signature.py" check </dev/null || status=$?
  if [ "$status" = 3 ]; then
    open "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles" </dev/null >/dev/null 2>&1 || true
  fi
  [ "$status" = 0 ] || exit "$status"

  quit_mail
  if [ "$mode" = install ]; then
    "$py" "$work/mail_signature.py" install "$work/config.json" "$work/rendered.json" </dev/null || status=$?
  else
    "$py" "$work/mail_signature.py" uninstall ${config:+"$work/config.json"} </dev/null || status=$?
  fi
  say "Opening Mail..."
  open -a Mail </dev/null >/dev/null 2>&1 || true
  [ "$status" = 0 ] || exit "$status"
  if [ "$mode" = install ]; then
    say "Done. New messages from that account start with the Angle signature; to change it, run a new command from the signature page."
  fi
}

# Everything runs from main, after bash has read the whole script: `curl | bash` feeds the script on stdin.
main "$@"
