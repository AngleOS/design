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
# Apple Mail's signature store, for dist/signature/install-mac.sh (the build embeds this file in it). Python 3.8+,
# standard library only: macOS ships python3 with the Command Line Tools.
#
#   mail_signature.py decode <config> <workdir>      base64url JSON config -> <workdir>/config.json (+ rendered.json
#                                                    when the config carries pre-rendered html)
#   mail_signature.py check                          exit 0 when Mail's data is there and readable
#   mail_signature.py install <config.json> <rendered.json>
#   mail_signature.py uninstall [<config.json>]
#
# Exit codes: 2 Mail never set up, 3 Full Disk Access needed, 4 bad config, 5 anything else.
#
# The store, as Mail writes it (macOS 12-26; V9 on 12, V10 on 13-15, V11 on later releases, so it is detected):
#   ~/Library/Mail/PersistenceInfo.plist      LastUsedVersionDirectoryName: "V10"
#   ~/Library/Mail/V10/<account UUID>/        one directory per account
#   ~/Library/Mail/V10/MailData/Signatures/
#     AllSignatures.plist                     [{SignatureIsRich, SignatureName, SignatureUniqueId}, ...]
#     AccountsMap.plist                       {<account UUID>: {AccountURL, Signatures: [<signature UUID>, ...]}}
#     <signature UUID>.mailsignature          a MIME part: headers, a blank line, the quoted-printable HTML body
# With Mail's iCloud sync on, ~/Library/Mobile Documents/com~apple~mail/Data/V<n>/Signatures/ holds the same files
# and is the source Mail restores the local copy from at launch, so both are written.
# Account addresses: AccountURL's authority (imap://user%40example.com/, or the user part of
# imap://user%40example.com@imap.example.com/); Exchange (ews://<id>/) and iCloud URLs carry none, so the addresses
# also come from ~/Library/Accounts/Accounts4.sqlite (ZUSERNAME, IdentityEmailAddress, EmailAliases), when it's
# readable. Mail writes MailData/Signatures/ only once someone opens its Signatures settings, so a Mac that never did
# has no AccountsMap.plist: the installer then adds the account's entry itself.
import base64
import json
import os
import plistlib
import quopri
import re
import shutil
import sqlite3
import stat
import subprocess
import sys
import time
import uuid
from urllib.parse import quote, unquote, urlsplit

NEVER_SET_UP, NEEDS_FDA, BAD_CONFIG, FAILED = 2, 3, 4, 5
NAMESPACE = "https://anglehq.net/brand/signature#"
EMAIL = re.compile(r"^[^\s@<>\"]+@[^\s@<>\"]+\.[^\s@<>\"]+$")
UUID_DIR = re.compile(r"^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$")
# Mail's own header block for an HTML signature (LF line endings: with CRLF Mail reads the signature as empty).
HEADERS = (
    "Content-Transfer-Encoding: quoted-printable\n"
    "Content-Type: text/html;\n"
    "\tcharset=utf-8\n"
    "Message-Id: <{uuid}>\n"
    "Mime-Version: 1.0 (Mac OS X Mail 16.0 \\(3826.400.131.1.6\\))\n"
    "\n"
)
BODY = ('<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head>'
        '<body dir="auto" style="word-wrap: break-word; -webkit-nbsp-mode: space; line-break: after-white-space;">'
        "{html}</body></html>")

HOME = os.path.expanduser("~")
FDA_HELP = """Terminal needs Full Disk Access to change Mail's signatures.
  macOS 13 and later: System Settings > Privacy & Security > Full Disk Access
  macOS 12:           System Preferences > Security & Privacy > Privacy > Full Disk Access
Turn on Terminal (or the terminal app you use), quit and reopen it, then run the command again.
You can turn it off again afterwards."""


class Fail(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def say(msg):
    print(msg, flush=True)


# ---------------------------------------------------------------- config

def decode(arg, workdir):
    try:
        raw = base64.urlsafe_b64decode(arg + "=" * (-len(arg) % 4))
        cfg = json.loads(raw.decode("utf-8"))
    except Exception:
        raise Fail(BAD_CONFIG, "That configuration isn't valid: copy the command again from the signature page.")
    if not isinstance(cfg, dict):
        raise Fail(BAD_CONFIG, "That configuration isn't valid: copy the command again from the signature page.")
    cfg = dict(cfg)
    name = " ".join(str(cfg.get("name") or "").split())
    email = str(cfg.get("email") or "").strip().lower()
    if not name:
        raise Fail(BAD_CONFIG, "The configuration has no name.")
    if not EMAIL.match(email):
        raise Fail(BAD_CONFIG, "The configuration has no valid email address.")
    cfg["name"], cfg["email"] = name, email
    with open(os.path.join(workdir, "config.json"), "w", encoding="utf-8") as f:
        json.dump(cfg, f)
    if isinstance(cfg.get("html"), str) and cfg["html"].strip():
        with open(os.path.join(workdir, "rendered.json"), "w", encoding="utf-8") as f:
            json.dump({"html": cfg["html"], "text": cfg.get("text") or ""}, f)


# ---------------------------------------------------------------- the store

def listdir(path):
    try:
        return os.listdir(path)
    except PermissionError:
        raise Fail(NEEDS_FDA, FDA_HELP)


def read_plist(path, default=None):
    if not os.path.exists(path):
        return default
    try:
        with open(path, "rb") as f:
            return plistlib.load(f)
    except PermissionError:
        raise Fail(NEEDS_FDA, FDA_HELP)


def write_plist(path, value):
    """Writes a plist atomically, keeping the file's format (Mail writes XML; binary stays binary)."""
    fmt = plistlib.FMT_XML
    if os.path.exists(path):
        with open(path, "rb") as f:
            if f.read(8) == b"bplist00":
                fmt = plistlib.FMT_BINARY
    tmp = path + ".angle-tmp"
    with open(tmp, "wb") as f:
        plistlib.dump(value, f, fmt=fmt)
    os.replace(tmp, path)


def version_dir(mail):
    """Mail's current data directory: PersistenceInfo.plist's LastUsedVersionDirectoryName, else the highest V<n>."""
    listdir(mail)  # without Full Disk Access this is where macOS says no
    info = read_plist(os.path.join(mail, "PersistenceInfo.plist"), {}) or {}
    last = info.get("LastUsedVersionDirectoryName") if isinstance(info, dict) else None
    if isinstance(last, str) and os.path.isdir(os.path.join(mail, last)):
        listdir(os.path.join(mail, last))
    if isinstance(last, str) and os.path.isdir(os.path.join(mail, last, "MailData")):
        return os.path.join(mail, last)
    found = sorted((int(d[1:]), d) for d in listdir(mail) if re.match(r"^V\d+$", d) and os.path.isdir(os.path.join(mail, d, "MailData")))
    return os.path.join(mail, found[-1][1]) if found else None


def stores():
    """[(label, signatures dir)]: Mail's local store first, then the iCloud one if Mail syncs through iCloud."""
    return locate()[1]


def locate():
    """(Mail's data directory, stores()); Fail when Mail was never set up or can't be read."""
    mail = os.path.join(HOME, "Library", "Mail")
    if not os.path.isdir(mail):
        raise Fail(NEVER_SET_UP, "Apple Mail has never been set up on this Mac (no ~/Library/Mail).\n"
                   "Open Mail, add your email account, then run this command again.")
    vdir = version_dir(mail)
    if not vdir:
        raise Fail(NEVER_SET_UP, "Apple Mail has never been set up on this Mac (no ~/Library/Mail/V*/MailData).\n"
                   "Open Mail, add your email account, then run this command again.")
    if not any(UUID_DIR.match(d) for d in listdir(vdir)):
        raise Fail(NEVER_SET_UP, "Apple Mail has no accounts yet. Open Mail, add your email account, then run this command again.")
    local = os.path.join(vdir, "MailData", "Signatures")
    if os.path.isdir(local):
        listdir(local)
    out = [("Mail/" + os.path.basename(vdir), local)]
    cloud = os.path.join(HOME, "Library", "Mobile Documents", "com~apple~mail", "Data")
    try:
        found = sorted((int(d[1:]), d) for d in os.listdir(cloud) if re.match(r"^V\d+$", d))
    except FileNotFoundError:
        found = []
    except PermissionError:
        raise Fail(NEEDS_FDA, FDA_HELP)
    for _, d in reversed(found):
        sig = os.path.join(cloud, d, "Signatures")
        if os.path.isfile(os.path.join(sig, "AllSignatures.plist")):
            out.append(("iCloud/" + d, sig))
            break
    return vdir, out


def account_dirs(vdir):
    """The account UUIDs Mail keeps data for (its V<n>/<UUID>/ directories)."""
    return sorted(d for d in listdir(vdir) if UUID_DIR.match(d) and os.path.isdir(os.path.join(vdir, d)))


def sig_uuid(email):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, NAMESPACE + email.strip().lower())).upper()


def sig_name(email):
    return "Angle (%s)" % email


def unlock(path):
    if hasattr(os, "chflags") and os.path.exists(path):
        flags = os.stat(path).st_flags
        if flags & stat.UF_IMMUTABLE:
            os.chflags(path, flags & ~stat.UF_IMMUTABLE)


def lock(path):
    """chflags uchg: Mail rewrites signature files when its settings open; a locked file keeps this one as it is."""
    if hasattr(os, "chflags"):
        os.chflags(path, os.stat(path).st_flags | stat.UF_IMMUTABLE)


def mailsignature(uid, html):
    body = quopri.encodestring(BODY.format(html=html).encode("utf-8")).decode("ascii")
    return (HEADERS.format(uuid=uid) + body).replace("\r\n", "\n")


def backup(store_list):
    stamp = time.strftime("%Y%m%d-%H%M%S")
    base = os.path.join(HOME, "Library", "Application Support", "Angle", "Signature backups")
    root, n = os.path.join(base, stamp), 1
    while os.path.exists(root):  # two runs in one second
        n += 1
        root = os.path.join(base, "%s-%d" % (stamp, n))
    for label, path in store_list:
        if os.path.isdir(path):
            # shutil.copy, not copy2: copy2 also copies the uchg flag, and a locked backup can't be cleaned up.
            shutil.copytree(path, os.path.join(root, label.replace("/", "-")), copy_function=shutil.copy)
    return root


# ---------------------------------------------------------------- accounts

def url_address(account_url):
    """The address an AccountURL records, or None (Exchange, iCloud): the user part, else the whole authority."""
    try:
        parts = urlsplit(account_url or "")
    except ValueError:
        return None
    netloc = parts.netloc
    if "@" in netloc:
        user = unquote(netloc.rsplit("@", 1)[0])
        return user.lower() if EMAIL.match(user) else None
    host = unquote(netloc)
    return host.lower() if EMAIL.match(host) else None


def keyed_strings(blob):
    """Every string in an NSKeyedArchiver plist (Accounts4.sqlite's property values)."""
    try:
        objects = plistlib.loads(blob).get("$objects", [])
    except Exception:
        return []
    return [o for o in objects if isinstance(o, str)]


def system_accounts():
    """{account UUID: {"type", "user", "addresses"}} from the macOS accounts database; {} when it can't be read."""
    path = os.path.join(HOME, "Library", "Accounts", "Accounts4.sqlite")
    if not os.path.isfile(path):
        return {}
    out = {}
    try:
        db = sqlite3.connect("file:%s?mode=ro" % quote(path), uri=True, timeout=2)
        try:
            accounts = db.execute("SELECT a.ZIDENTIFIER, t.ZIDENTIFIER, a.ZUSERNAME FROM ZACCOUNT a "
                                  "LEFT JOIN ZACCOUNTTYPE t ON a.ZACCOUNTTYPE = t.Z_PK").fetchall()
            props = db.execute("SELECT a.ZIDENTIFIER, p.ZVALUE FROM ZACCOUNTPROPERTY p JOIN ZACCOUNT a ON p.ZOWNER = a.Z_PK "
                               "WHERE p.ZKEY IN ('IdentityEmailAddress', 'EmailAliases')").fetchall()
        finally:
            db.close()
    except sqlite3.Error:
        return {}
    for ident, kind, user in accounts:
        if ident:
            out[ident] = {"type": kind or "", "user": user if isinstance(user, str) else "", "addresses": set()}
            if isinstance(user, str) and EMAIL.match(user.strip()):
                out[ident]["addresses"].add(user.strip().lower())
    for ident, blob in props:
        if ident in out and isinstance(blob, bytes):
            for s in keyed_strings(blob):
                if EMAIL.match(s.strip()):
                    out[ident]["addresses"].add(s.strip().lower())
    return out


def system_addresses(accounts):
    return {ident: a["addresses"] for ident, a in accounts.items() if a["addresses"]}


def new_map_entry(account, uid):
    """An AccountsMap entry for an account Mail hasn't listed yet, in the form Mail writes for IMAP accounts."""
    entry = {"Signatures": [uid]}
    if account.get("type") == "com.apple.account.IMAP" and account.get("user"):
        entry = {"AccountURL": "imap://%s/" % quote(account["user"], safe=""), "Signatures": [uid]}
    return entry


def accounts_for(email, accounts_map, extra):
    """The account UUIDs in AccountsMap whose address is `email`."""
    hits = []
    for ident, entry in (accounts_map or {}).items():
        addrs = set(extra.get(ident, set()))
        if isinstance(entry, dict):
            a = url_address(entry.get("AccountURL"))
            if a:
                addrs.add(a)
        if email in addrs:
            hits.append(ident)
    return sorted(hits)


def describe_accounts(accounts_map, extra):
    out = []
    for ident, entry in sorted((accounts_map or {}).items()):
        a = url_address(entry.get("AccountURL")) if isinstance(entry, dict) else None
        addrs = sorted(set(extra.get(ident, set())) | ({a} if a else set()))
        out.append("%s (%s)" % (", ".join(addrs) or "no address", ident))
    return out


# ---------------------------------------------------------------- install / uninstall

def install(config_path, rendered_path):
    with open(config_path, encoding="utf-8") as f:
        cfg = json.load(f)
    with open(rendered_path, encoding="utf-8") as f:
        html = json.load(f)["html"]
    email = cfg["email"]
    uid, name = sig_uuid(email), sig_name(email)
    vdir, store_list = locate()
    say("Backed up Mail's signatures to %s" % backup(store_list))
    accounts = system_accounts()
    extra = system_addresses(accounts)
    # Accounts Mail keeps data for whose address is this one, for maps that don't list them yet.
    unlisted = [d for d in account_dirs(vdir) if email in extra.get(d, set())]
    attached = set()
    for label, path in store_list:
        os.makedirs(path, exist_ok=True)
        file = os.path.join(path, uid + ".mailsignature")
        unlock(file)
        with open(file, "w", encoding="utf-8", newline="\n") as f:
            f.write(mailsignature(uid, html))
        os.chmod(file, 0o644)
        lock(file)

        index_path = os.path.join(path, "AllSignatures.plist")
        index = read_plist(index_path, [])
        if not isinstance(index, list):
            raise Fail(FAILED, "%s isn't the list Mail writes; not touching it." % index_path)
        entry = {"SignatureIsRich": True, "SignatureName": name, "SignatureUniqueId": uid}
        mine = [i for i, e in enumerate(index) if isinstance(e, dict) and e.get("SignatureUniqueId") == uid]
        if mine:
            index[mine[0]].update(entry)
        else:
            index.append(entry)
        write_plist(index_path, index)

        map_path = os.path.join(path, "AccountsMap.plist")
        amap = read_plist(map_path, {})
        if not isinstance(amap, dict):
            raise Fail(FAILED, "%s isn't the dictionary Mail writes; not touching it." % map_path)
        for ident in accounts_for(email, amap, extra):
            sigs = [s for s in amap[ident].get("Signatures", []) if s != uid]
            amap[ident]["Signatures"] = [uid] + sigs
            attached.add(ident)
        for ident in unlisted:
            if ident not in amap:
                amap[ident] = new_map_entry(accounts.get(ident, {}), uid)
                attached.add(ident)
        if amap or os.path.exists(map_path):
            write_plist(map_path, amap)
        say("Wrote %s to %s" % (name, label))
    if attached:
        for ident in sorted(attached):
            # Mail's per-account choice of signature (com.apple.mail SignaturesSelected: account UUID -> signature UUID).
            try:
                subprocess.run(["defaults", "write", "com.apple.mail", "SignaturesSelected", "-dict-add", ident, uid], check=False)
            except OSError:
                pass
        say("Attached it to the account for %s and chose it as that account's signature." % email)
    else:
        local_map = read_plist(os.path.join(store_list[0][1], "AccountsMap.plist"), {}) or {}
        known = describe_accounts(local_map, extra) or ["%s (%s)" % (", ".join(sorted(extra.get(d, ()))) or "no address", d)
                                                         for d in account_dirs(vdir)]
        say("No Mail account with the address %s was found%s" % (email, ":\n  " + "\n  ".join(known) if known else "."))
        say("The signature is installed: in Mail, open Settings > Signatures and drag \"%s\" from All Signatures "
            "onto your account." % name)


def is_ours(entry, path):
    uid = entry.get("SignatureUniqueId")
    if not isinstance(uid, str):
        return False
    candidates = set(re.findall(r"^Angle \((.+)\)$", str(entry.get("SignatureName") or "")))
    file = os.path.join(path, uid + ".mailsignature")
    if os.path.isfile(file):
        with open(file, "rb") as f:
            raw = f.read()
        body = quopri.decodestring(raw.split(b"\n\n", 1)[-1]).decode("utf-8", "replace")
        candidates.update(re.findall(r'href="mailto:([^"?]+)', body))
    return any(sig_uuid(e) == uid for e in candidates)


def uninstall(config_path=None):
    only = None
    if config_path:
        with open(config_path, encoding="utf-8") as f:
            only = sig_uuid(json.load(f)["email"])
    store_list = stores()
    removed = set()
    for label, path in store_list:
        index_path = os.path.join(path, "AllSignatures.plist")
        index = read_plist(index_path, [])
        if not isinstance(index, list):
            continue
        gone = [e["SignatureUniqueId"] for e in index if isinstance(e, dict) and is_ours(e, path)
                and (only is None or e["SignatureUniqueId"] == only)]
        if not gone:
            continue
        if not removed:
            say("Backed up Mail's signatures to %s" % backup(store_list))
        write_plist(index_path, [e for e in index if not (isinstance(e, dict) and e.get("SignatureUniqueId") in gone)])
        map_path = os.path.join(path, "AccountsMap.plist")
        amap = read_plist(map_path)
        if isinstance(amap, dict):
            for entry in amap.values():
                if isinstance(entry, dict) and isinstance(entry.get("Signatures"), list):
                    entry["Signatures"] = [s for s in entry["Signatures"] if s not in gone]
            write_plist(map_path, amap)
        for uid in gone:
            file = os.path.join(path, uid + ".mailsignature")
            unlock(file)
            if os.path.exists(file):
                os.remove(file)
        removed.update(gone)
        say("Removed %d Angle signature%s from %s" % (len(gone), "" if len(gone) == 1 else "s", label))
    if not removed:
        say("No Angle signature is installed in Mail.")


def main(argv):
    cmd = argv[1] if len(argv) > 1 else ""
    try:
        if cmd == "decode" and len(argv) == 4:
            decode(argv[2], argv[3])
        elif cmd == "check" and len(argv) == 2:
            stores()
        elif cmd == "install" and len(argv) == 4:
            install(argv[2], argv[3])
        elif cmd == "uninstall" and len(argv) in (2, 3):
            uninstall(argv[2] if len(argv) == 3 else None)
        else:
            print("usage: mail_signature.py decode|check|install|uninstall ...", file=sys.stderr)
            return FAILED
    except Fail as e:
        print(str(e), file=sys.stderr)
        return e.code
    except PermissionError as e:
        print("%s\n(%s)" % (FDA_HELP, e), file=sys.stderr)
        return NEEDS_FDA
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
ANGLE_PY_EOF
  cat >"$work/render.js" <<'ANGLE_JS_EOF'
// Angle's email signature: one pure renderer for the signature page (dist/signature/index.html), the CLI
// (`angle-brand signature`), the macOS installer (dist/signature/install-mac.sh runs this file under JavaScript for
// Automation) and the tests. It imports nothing and uses no Node or browser API outside encode/decodeSignatureConfig,
// so the build can inline it into the page and the installer as it is.
//
// The fields people enter (name, title, phone lines, email) are personal: they live only in the browser or on the
// command line that renders them, never in git or on the CDN.
//
// Email-client rules the HTML keeps: tables for layout, inline styles only (Gmail drops <style> and classes in
// signatures), no web fonts, no script, a remote logo with explicit width and height, and links coloured on the <a>
// itself so Outlook, Gmail and iOS don't turn them blue and underlined.

/** Brand constants of the signature: the same for everyone at Angle. */
const SIGNATURE = {
  site: { label: "anglehq.net", url: "https://anglehq.net" },
  tagline: ["Software Engineering", "Systems Integration", "Advanced Technologies"],
  // The logo styles, each dist/<file> served from the CDN at 2x or more of its display size. `chip`, the default
  // (src/compose.mjs emailChip, 384x92 shown 192x46): Pear and white on a rounded Night tile with transparent
  // corners. Apple Mail and iOS don't recolour images in dark mode, and Gmail's apps and Outlook invert the message
  // round them, so a logo that brings its own ground reads the same on white and on dark. `night` and `light` are the
  // email header plates (emailLogo, 800x112 shown 200x28); `light` (Pear and Night on white, p. 6) is a white band
  // in dark mode.
  logos: {
    chip: { file: "email/angle-email-logo-chip.png", width: 192, height: 46 },
    night: { file: "email/angle-email-logo-night.png", width: 200, height: 28 },
    light: { file: "email/angle-email-logo-light.png", width: 200, height: 28 },
  },
  cdn: "https://cdn.anglehq.net/brand/",
  installer: "https://cdn.anglehq.net/brand/signature/install-mac.sh",
  page: "https://cdn.anglehq.net/brand/signature/index.html",
};

// Colours (tests/signature.test.mjs checks them): none for the name, so it takes the client's own text colour, black in
// light mode and white in dark (a set dark ink stays black on black in iOS Mail, which keeps pasted colours as they
// are); a mid-tone grey-green for everything else, which reads on white (5.5:1) and stays legible on a dark message
// when a client leaves it as it is; Silver for the rule and the separators. No background colour anywhere: the
// clients' dark modes handle text on none best, and the logo chip carries its own ground.
const SIGNATURE_INK = { text: "#5F6B66", rule: "#C8C8C8" };

const FONT = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
const DOT = "&#8226;";

/** HTML-escapes text and attribute values; non-ASCII becomes numeric entities so the markup is plain ASCII. */
function escapeHtml(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])
    .replace(/[^\x00-\x7F]/gu, (c) => `&#${c.codePointAt(0)};`);
}

const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

/**
 * The fields, trimmed, with empty phone lines dropped: { name, title, email, phones: [{ label, number }], logo }.
 * Accepts `phones` as objects or as "Label: number" strings; `logo` is a SIGNATURE.logos style ("chip" by default).
 */
function normalizeSignature(input = {}) {
  const phones = (Array.isArray(input.phones) ? input.phones : []).map((p) => {
    if (typeof p === "string") {
      const m = /^([^:]*):(.*)$/.exec(p);
      return m ? { label: clean(m[1]), number: clean(m[2]) } : { label: "", number: clean(p) };
    }
    return { label: clean(p?.label), number: clean(p?.number) };
  }).filter((p) => p.number);
  const logo = Object.prototype.hasOwnProperty.call(SIGNATURE.logos, input.logo) ? input.logo : "chip";
  return { name: clean(input.name), title: clean(input.title), email: clean(input.email).toLowerCase(), phones, logo };
}

/** What's missing or wrong, as sentences; [] when the signature is ready. */
function signatureProblems(input) {
  const f = normalizeSignature(input);
  const out = [];
  if (!f.name) out.push("Enter a name.");
  if (!f.email) out.push("Enter an email address.");
  else if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(f.email)) out.push("Enter a valid email address.");
  for (const p of f.phones) if (!/\d/.test(p.number)) out.push(`"${p.number}" isn't a phone number.`);
  return out;
}

/** A tel: URI: digits with a leading +; ten digits are taken as a North American number (+1). */
function telHref(number) {
  const plus = String(number).trim().startsWith("+");
  const digits = String(number).replace(/\D/g, "");
  if (plus) return `tel:+${digits}`;
  if (digits.length === 10) return `tel:+1${digits}`;
  if (digits.length === 11 && digits[0] === "1") return `tel:+${digits}`;
  return `tel:${digits}`;
}

const link = (href, text, extra = "") =>
  `<a href="${escapeHtml(href)}" style="color:${SIGNATURE_INK.text};text-decoration:none;${extra}">${escapeHtml(text)}</a>`;
const row = (style, body) => `<tr><td style="${style}">${body}</td></tr>`;
const sep = `<span style="color:${SIGNATURE_INK.rule};">&nbsp;&nbsp;${DOT}&nbsp;&nbsp;</span>`;
const line = `font-family:${FONT};font-size:13px;line-height:20px;color:${SIGNATURE_INK.text};`;

/** The signature as email-safe HTML: one table, inline styles, ASCII only. */
function signatureHtml(input) {
  const f = normalizeSignature(input);
  const L = SIGNATURE.logos[f.logo];
  const rows = [
    row("padding:0 0 14px 0;", `<a href="${SIGNATURE.site.url}" style="text-decoration:none;"><img src="${SIGNATURE.cdn}${L.file}" width="${L.width}" height="${L.height}" alt="Angle" style="display:block;border:0;outline:none;width:${L.width}px;height:${L.height}px;"></a>`),
  ];
  if (f.name) rows.push(row(`padding:0;font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;`, escapeHtml(f.name)));
  if (f.title) rows.push(row(`padding:0;font-family:${FONT};font-size:13px;line-height:18px;color:${SIGNATURE_INK.text};`, escapeHtml(f.title)));
  const details = [];
  if (f.phones.length) {
    details.push(f.phones.map((p) => (p.label ? `<span style="color:${SIGNATURE_INK.text};font-weight:600;">${escapeHtml(p.label)}</span>&nbsp;` : "") +
      link(telHref(p.number), p.number, "white-space:nowrap;")).join(sep));
  }
  if (f.email) details.push(link(`mailto:${f.email}`, f.email));
  details.push(link(SIGNATURE.site.url, SIGNATURE.site.label));
  details.forEach((d, i) => rows.push(row(`padding:${i === 0 && (f.name || f.title) ? "6px" : "0"} 0 0 0;${line}`, d)));
  rows.push(row("padding:12px 0 0 0;", `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;"><tr><td style="border-top:1px solid ${SIGNATURE_INK.rule};font-size:0;line-height:0;height:1px;">&nbsp;</td></tr></table>`));
  rows.push(row(`padding:8px 0 0 0;font-family:${FONT};font-size:12px;line-height:17px;font-style:italic;color:${SIGNATURE_INK.text};`,
    SIGNATURE.tagline.map(escapeHtml).join(` ${DOT} `)));
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${rows.join("")}</table>`;
}

/** The signature as plain text, for clients and paste targets that take no HTML. */
function signatureText(input) {
  const f = normalizeSignature(input);
  const out = [];
  if (f.name) out.push(f.name);
  if (f.title) out.push(f.title);
  if (f.phones.length) out.push(f.phones.map((p) => (p.label ? `${p.label}: ${p.number}` : p.number)).join(" \u2022 "));
  if (f.email) out.push(f.email);
  out.push(SIGNATURE.site.label, "", SIGNATURE.tagline.join(" \u2022 "));
  return out.join("\n") + "\n";
}

/** Both forms: { html, text }. */
function renderSignature(input) {
  return { html: signatureHtml(input), text: signatureText(input) };
}

/** What the page's copy button writes to the clipboard, by MIME type (one ClipboardItem). */
function clipboardPayload(input) {
  const { html, text } = renderSignature(input);
  return { "text/html": `<meta charset="utf-8">${html}`, "text/plain": text };
}

/** The fields as a base64url JSON string: the installer's argument. Only the fields, never pre-rendered HTML. */
function encodeSignatureConfig(input) {
  const f = normalizeSignature(input);
  const json = JSON.stringify({ v: 1, name: f.name, title: f.title || undefined, email: f.email, phones: f.phones,
    logo: f.logo === "chip" ? undefined : f.logo });
  let bin = "";
  for (const b of new TextEncoder().encode(json)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The inverse of encodeSignatureConfig. */
function decodeSignatureConfig(s) {
  const b64 = String(s).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
}

/** The one-line Terminal command that installs this signature into Apple Mail on a Mac. */
function macInstallCommand(input) {
  return `curl -fsSL ${SIGNATURE.installer} | bash -s -- ${encodeSignatureConfig(input)}`;
}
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
