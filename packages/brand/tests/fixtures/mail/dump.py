# Reads a Mail signatures directory back for tests/install-mac.test.mjs, as JSON: the two plists and each
# .mailsignature file's headers and decoded body.
#
#   python3 dump.py <Signatures dir>
import json
import os
import plistlib
import quopri
import sys


def plist(path):
    if not os.path.exists(path):
        return None
    with open(path, "rb") as f:
        raw = f.read()
    return {"format": "binary" if raw.startswith(b"bplist00") else "xml", "value": plistlib.loads(raw)}


def main(d):
    out = {"all": plist(os.path.join(d, "AllSignatures.plist")), "map": plist(os.path.join(d, "AccountsMap.plist")), "files": {}}
    for name in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if name.endswith(".mailsignature"):
            with open(os.path.join(d, name), "rb") as f:
                raw = f.read()
            head, _, body = raw.partition(b"\n\n")
            enc = "quoted-printable" in head.decode("ascii")
            out["files"][name] = {"raw": raw.decode("utf-8"), "headers": head.decode("ascii"),
                                  "body": (quopri.decodestring(body) if enc else body).decode("utf-8")}
    print(json.dumps(out))


if __name__ == "__main__":
    main(sys.argv[1])
