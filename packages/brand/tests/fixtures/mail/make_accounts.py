# Builds a ~/Library/Accounts/Accounts4.sqlite for tests/install-mac.test.mjs in the format macOS writes: the Core Data
# tables (schema copied from macOS 12's own database, empty of data) and account properties as NSKeyedArchiver binary
# plists (IdentityEmailAddress: a string; EmailAliases: an array of dictionaries). Fake accounts only.
#
#   python3 make_accounts.py <Accounts4.sqlite> '<json: [{"id", "type", "user", "identity", "aliases"}]>'
import json
import plistlib
import sqlite3
import sys

SCHEMA = """
CREATE TABLE ZACCOUNT ( Z_PK INTEGER PRIMARY KEY, Z_ENT INTEGER, Z_OPT INTEGER, ZACTIVE INTEGER, ZAUTHENTICATED INTEGER,
  ZSUPPORTSAUTHENTICATION INTEGER, ZVISIBLE INTEGER, ZWARMINGUP INTEGER, ZACCOUNTTYPE INTEGER, ZPARENTACCOUNT INTEGER,
  ZDATE TIMESTAMP, ZLASTCREDENTIALRENEWALREJECTIONDATE TIMESTAMP, ZACCOUNTDESCRIPTION VARCHAR, ZAUTHENTICATIONTYPE VARCHAR,
  ZCREDENTIALTYPE VARCHAR, ZIDENTIFIER VARCHAR, ZMODIFICATIONID VARCHAR, ZOWNINGBUNDLEID VARCHAR, ZUSERNAME VARCHAR,
  ZDATACLASSPROPERTIES BLOB );
CREATE INDEX ZACCOUNT_ZACCOUNTTYPE_INDEX ON ZACCOUNT (ZACCOUNTTYPE);
CREATE INDEX ZACCOUNT_ZPARENTACCOUNT_INDEX ON ZACCOUNT (ZPARENTACCOUNT);
CREATE TABLE ZACCOUNTTYPE ( Z_PK INTEGER PRIMARY KEY, Z_ENT INTEGER, Z_OPT INTEGER, ZOBSOLETE INTEGER,
  ZSUPPORTSAUTHENTICATION INTEGER, ZSUPPORTSMULTIPLEACCOUNTS INTEGER, ZVISIBILITY INTEGER, ZACCOUNTTYPEDESCRIPTION VARCHAR,
  ZCREDENTIALPROTECTIONPOLICY VARCHAR, ZCREDENTIALTYPE VARCHAR, ZIDENTIFIER VARCHAR, ZOWNINGBUNDLEID VARCHAR );
CREATE TABLE ZACCOUNTPROPERTY ( Z_PK INTEGER PRIMARY KEY, Z_ENT INTEGER, Z_OPT INTEGER, ZOWNER INTEGER, ZKEY VARCHAR,
  ZVALUE BLOB );
CREATE INDEX ZACCOUNTPROPERTY_ZOWNER_INDEX ON ZACCOUNTPROPERTY (ZOWNER);
"""
TYPES = ["com.apple.account.IMAP", "com.apple.account.Exchange", "com.apple.account.OnMyDevice"]


def archive(objects, root=1):
    return plistlib.dumps({"$version": 100000, "$archiver": "NSKeyedArchiver", "$top": {"root": plistlib.UID(root)},
                           "$objects": objects}, fmt=plistlib.FMT_BINARY)


def identity(address):
    return archive(["$null", address])


def aliases(name, addresses):
    """EmailAliases: [{DisplayName, IsEnabled, EmailAddresses: [{EmailAddress, IsDefault, IsPrimary}]}]."""
    objects = ["$null", None]
    dict_class, array_class = 2, 3
    objects += [{"$classname": "NSDictionary", "$classes": ["NSDictionary", "NSObject"]},
                {"$classname": "NSArray", "$classes": ["NSArray", "NSObject"]}]

    def add(o):
        objects.append(o)
        return plistlib.UID(len(objects) - 1)

    k = {n: add(n) for n in ["DisplayName", "IsEnabled", "EmailAddresses", "EmailAddress", "IsDefault", "IsPrimary"]}
    true = add(True)
    entries = []
    for a in addresses:
        entries.append(add({"NS.keys": [k["EmailAddress"], k["IsDefault"], k["IsPrimary"]],
                            "NS.objects": [add(a), true, true], "$class": plistlib.UID(dict_class)}))
    inner = add({"NS.objects": entries, "$class": plistlib.UID(array_class)})
    alias = add({"NS.keys": [k["DisplayName"], k["IsEnabled"], k["EmailAddresses"]],
                 "NS.objects": [add(name), true, inner], "$class": plistlib.UID(dict_class)})
    objects[1] = {"NS.objects": [alias], "$class": plistlib.UID(array_class)}
    return archive(objects)


def main(path, accounts):
    db = sqlite3.connect(path)
    db.executescript(SCHEMA)
    for i, t in enumerate(TYPES, 1):
        db.execute("INSERT INTO ZACCOUNTTYPE (Z_PK, Z_ENT, Z_OPT, ZIDENTIFIER) VALUES (?, 2, 1, ?)", (i, t))
    prop = 0
    for pk, a in enumerate(accounts, 1):
        db.execute("INSERT INTO ZACCOUNT (Z_PK, Z_ENT, Z_OPT, ZACTIVE, ZACCOUNTTYPE, ZIDENTIFIER, ZUSERNAME) "
                   "VALUES (?, 1, 1, 1, ?, ?, ?)", (pk, TYPES.index(a["type"]) + 1, a["id"], a.get("user")))
        values = []
        if a.get("identity"):
            values.append(("IdentityEmailAddress", identity(a["identity"])))
        if a.get("aliases"):
            values.append(("EmailAliases", aliases("Fake Person", a["aliases"])))
        values.append(("Hostname", plistlib.dumps("mail.example.com", fmt=plistlib.FMT_BINARY)))
        for key, blob in values:
            prop += 1
            db.execute("INSERT INTO ZACCOUNTPROPERTY (Z_PK, Z_ENT, Z_OPT, ZOWNER, ZKEY, ZVALUE) VALUES (?, 3, 1, ?, ?, ?)",
                       (prop, pk, key, blob))
    db.commit()
    db.close()


if __name__ == "__main__":
    main(sys.argv[1], json.loads(sys.argv[2]))
