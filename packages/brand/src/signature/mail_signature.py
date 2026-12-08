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
