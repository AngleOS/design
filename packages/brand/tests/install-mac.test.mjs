// The built Mac installer (dist/signature/install-mac.sh), run as `bash install-mac.sh <config>` against a fake home:
// Mail's store from tests/fixtures/mail/ (the plists and .mailsignature files in the formats Mail writes, fake
// accounts), an Accounts4.sqlite built in macOS's schema, and stubs for the commands that touch the real Mac (open,
// defaults, pgrep, and osascript's quit). The signature is rendered by JavaScript for Automation on macOS, as it is for
// real; elsewhere a stub runs the same embedded script in node:vm. Needs python3, as the installer does.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { encodeSignatureConfig, signatureHtml } from "../lib/signature.js";

const root = new URL("..", import.meta.url).pathname;
const installer = join(root, "dist/signature/install-mac.sh");
const fixtures = join(root, "tests/fixtures/mail");
const darwin = process.platform === "darwin";
const python = spawnSync("python3", ["--version"]).status === 0;
const skip = python ? false : "python3 isn't installed";

const A1 = "11111111-1111-4111-8111-111111111111"; // imap://avery%40example.com/
const A2 = "22222222-2222-4222-8222-222222222222"; // imap://sam%40example.org@imap.example.org/
const A3 = "33333333-3333-4333-8333-333333333333"; // ews://…, its address only in Accounts4.sqlite
const S1 = "44444444-4444-4444-8444-444444444444";
const S2 = "55555555-5555-4555-8555-555555555555";
const AVERY = { name: "Avery Example", title: "Principal Engineer", email: "avery@example.com", phones: ["Work: (555) 010-0100", "Cell: (555) 010-0199"] };

/** uuid5(NAMESPACE_URL, …), uppercase: the installer's signature id for an address. */
function sigUuid(email) {
  const ns = Buffer.from("6ba7b8119dad11d180b400c04fd430c8", "hex");
  const h = createHash("sha1").update(Buffer.concat([ns, Buffer.from(`https://anglehq.net/brand/signature#${email}`)])).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex").toUpperCase();
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

const homes = [];
after(() => {
  for (const h of homes) {
    if (darwin) spawnSync("chflags", ["-R", "nouchg", h]);
    rmSync(h, { recursive: true, force: true });
  }
});

/**
 * A fake home. `store`: copy the fixture store (V10, Signatures with two signatures and three accounts); `version`:
 * the V<n> directory; `accounts`: Accounts4.sqlite rows; `icloud`: an iCloud signatures store too; `mail: false`: no
 * ~/Library/Mail at all; `running`: Mail is running until the installer asks it to quit.
 */
function home({ store = true, version = "V10", accounts = [], icloud = false, mail = true, dirs = [A1, A2, A3], running = false } = {}) {
  const h = mkdtempSync(join(tmpdir(), "angle-sig-home-"));
  homes.push(h);
  const stubs = join(h, ".stubs");
  mkdirSync(stubs);
  const log = join(h, ".log");
  writeFileSync(log, "");
  const sh = (name, body) => { writeFileSync(join(stubs, name), `#!/bin/bash\n${body}\n`); chmodSync(join(stubs, name), 0o755); };
  sh("open", `echo "open $*" >> "${log}"`);
  sh("defaults", `echo "defaults $*" >> "${log}"`);
  sh("pgrep", `[ -f "${h}/.running" ] && [ ! -f "${h}/.quit" ]`);
  writeFileSync(join(stubs, "jxa.mjs"), `import vm from "node:vm"; import { readFileSync } from "node:fs";
const ctx = vm.createContext({ TextEncoder, TextDecoder, btoa, atob });
vm.runInContext(readFileSync(process.argv[2], "utf8"), ctx);
process.stdout.write(ctx.run([process.argv[3]]) + "\\n");`);
  sh("osascript", `if [ "$1" = -l ]; then echo "osascript -l $2" >> "${log}"; ${darwin ? 'exec /usr/bin/osascript "$@"' : `exec node "${stubs}/jxa.mjs" "$3" "$4"`}; fi
echo "osascript $*" >> "${log}"; touch "${h}/.quit"`);
  if (running) writeFileSync(join(h, ".running"), "");
  const lib = join(h, "Library");
  if (mail) {
    const v = join(lib, "Mail", version);
    mkdirSync(join(v, "MailData"), { recursive: true });
    for (const d of dirs) mkdirSync(join(v, d));
    writeFileSync(join(lib, "Mail/PersistenceInfo.plist"), readFileSync(join(fixtures, "store/PersistenceInfo.plist"), "utf8").replace("V10", version));
    if (store) cpSync(join(fixtures, "store/Signatures"), join(v, "MailData/Signatures"), { recursive: true });
  }
  if (icloud) cpSync(join(fixtures, "store/Signatures"), join(lib, "Mobile Documents/com~apple~mail/Data/V10/Signatures"), { recursive: true });
  if (accounts.length) {
    mkdirSync(join(lib, "Accounts"), { recursive: true });
    execFileSync("python3", [join(fixtures, "make_accounts.py"), join(lib, "Accounts/Accounts4.sqlite"), JSON.stringify(accounts)]);
  }
  const run = (...args) => {
    writeFileSync(log, ""); // each run's commands only
    const r = spawnSync("bash", [installer, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      env: { HOME: h, TMPDIR: h, PATH: `${stubs}:${process.env.PATH}`, LANG: "en_US.UTF-8" } });
    return { status: r.status, out: r.stdout, err: r.stderr, log: readFileSync(log, "utf8") };
  };
  const sigs = (dir = join(lib, "Mail", version, "MailData/Signatures")) =>
    JSON.parse(execFileSync("python3", [join(fixtures, "dump.py"), dir], { encoding: "utf8" }));
  return { h, lib, run, sigs, icloudDir: join(lib, "Mobile Documents/com~apple~mail/Data/V10/Signatures") };
}

const locked = (file) => execFileSync("ls", ["-lO", file], { encoding: "utf8" }).includes("uchg");

test("installs into Mail's store: the .mailsignature file, AllSignatures, the account's AccountsMap entry", { skip }, () => {
  const m = home({ running: true });
  const r = m.run(encodeSignatureConfig(AVERY));
  assert.equal(r.status, 0, r.err);
  const uid = sigUuid("avery@example.com");
  const s = m.sigs();
  // Mail's own format: these headers, LF line endings, quoted-printable HTML in Mail's body wrapper.
  const file = s.files[`${uid}.mailsignature`];
  assert.equal(file.headers, `Content-Transfer-Encoding: quoted-printable\nContent-Type: text/html;\n\tcharset=utf-8\nMessage-Id: <${uid}>\nMime-Version: 1.0 (Mac OS X Mail 16.0 \\(3826.400.131.1.6\\))`);
  assert.ok(!file.raw.includes("\r"));
  assert.ok(file.body.startsWith('<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body dir="auto"'));
  assert.ok(file.body.includes(signatureHtml(AVERY)), "rendered by the same renderer");
  assert.equal(s.all.format, "xml");
  assert.deepEqual(s.all.value.map((e) => e.SignatureUniqueId), [S1, S2, uid]);
  assert.deepEqual(s.all.value[2], { SignatureIsRich: true, SignatureName: "Angle (avery@example.com)", SignatureUniqueId: uid });
  assert.deepEqual(s.map.value[A1], { AccountURL: "imap://avery%40example.com/", Signatures: [uid, S1] });
  assert.deepEqual(s.map.value[A2].Signatures, []);
  assert.deepEqual(s.map.value[A3].Signatures, [S2]);
  // Quit Mail, render with JavaScript for Automation, choose the signature for the account, reopen Mail.
  assert.match(r.log, /osascript -e if application "Mail" is running then tell application "Mail" to quit/);
  assert.match(r.log, /osascript -l JavaScript/);
  assert.match(r.log, new RegExp(`defaults write com.apple.mail SignaturesSelected -dict-add ${A1} ${uid}`));
  assert.match(r.log, /open -a Mail\n$/);
  // A backup of what was there before.
  const backups = join(m.lib, "Application Support/Angle/Signature backups");
  const [stamp] = readdirSync(backups);
  assert.deepEqual(readdirSync(join(backups, stamp, "Mail-V10")).sort(), ["44444444-4444-4444-8444-444444444444.mailsignature",
    "55555555-5555-4555-8555-555555555555.mailsignature", "AccountsMap.plist", "AllSignatures.plist"]);
  if (darwin) assert.ok(locked(join(m.lib, "Mail/V10/MailData/Signatures", `${uid}.mailsignature`)), "locked with chflags uchg");
});

test("running it again updates the signature in place", { skip }, () => {
  const m = home();
  assert.equal(m.run(encodeSignatureConfig(AVERY)).status, 0);
  const r = m.run(encodeSignatureConfig({ ...AVERY, title: "Founder" }));
  assert.equal(r.status, 0, r.err);
  const uid = sigUuid("avery@example.com");
  const s = m.sigs();
  assert.equal(s.all.value.filter((e) => e.SignatureUniqueId === uid).length, 1);
  assert.deepEqual(s.map.value[A1].Signatures, [uid, S1]);
  assert.ok(s.files[`${uid}.mailsignature`].body.includes(">Founder<"));
  assert.ok(!r.log.includes("osascript -e"), "Mail wasn't running, so nothing asked it to quit");
});

test("matches the older AccountURL form and Exchange accounts through the accounts database", { skip }, () => {
  const m = home({ accounts: [{ id: A3, type: "com.apple.account.Exchange", user: "EXAMPLE\\fake", aliases: ["ex@example.net"] }] });
  assert.equal(m.run(encodeSignatureConfig({ name: "Sam Example", email: "Sam@Example.org" })).status, 0);
  assert.deepEqual(m.sigs().map.value[A2].Signatures, [sigUuid("sam@example.org")]);
  const r = m.run(encodeSignatureConfig({ name: "Ex Example", email: "ex@example.net" }));
  assert.equal(r.status, 0, r.err);
  assert.deepEqual(m.sigs().map.value[A3].Signatures, [sigUuid("ex@example.net"), S2]);
});

test("a Mac whose Mail never opened its Signatures settings gets the store and the account's entry (V9, macOS 12)", { skip }, () => {
  const m = home({ store: false, version: "V9", dirs: [A1, A3],
    accounts: [{ id: A1, type: "com.apple.account.IMAP", user: "avery@example.com", identity: "avery@example.com", aliases: ["avery@example.com"] }] });
  const r = m.run(encodeSignatureConfig(AVERY));
  assert.equal(r.status, 0, r.err);
  const uid = sigUuid("avery@example.com");
  const s = m.sigs();
  assert.deepEqual(s.all.value, [{ SignatureIsRich: true, SignatureName: "Angle (avery@example.com)", SignatureUniqueId: uid }]);
  assert.deepEqual(s.map.value, { [A1]: { AccountURL: "imap://avery%40example.com/", Signatures: [uid] } });
});

test("with no matching account it installs the signature and says how to attach it", { skip }, () => {
  const m = home();
  const r = m.run(encodeSignatureConfig({ ...AVERY, email: "nobody@example.com" }));
  assert.equal(r.status, 0, r.err);
  assert.match(r.out, /No Mail account with the address nobody@example\.com was found:\n {2}avery@example\.com \(1111/);
  assert.match(r.out, /drag "Angle \(nobody@example\.com\)"/);
  assert.ok(m.sigs().all.value.some((e) => e.SignatureUniqueId === sigUuid("nobody@example.com")));
});

test("writes the iCloud copy too when Mail syncs signatures through iCloud", { skip }, () => {
  const m = home({ icloud: true });
  const r = m.run(encodeSignatureConfig(AVERY));
  assert.equal(r.status, 0, r.err);
  const uid = sigUuid("avery@example.com");
  const cloud = m.sigs(m.icloudDir);
  assert.ok(cloud.files[`${uid}.mailsignature`]);
  assert.deepEqual(cloud.map.value[A1].Signatures, [uid, S1]);
  assert.match(r.out, /Wrote Angle \(avery@example\.com\) to iCloud\/V10/);
});

test("takes pre-rendered HTML from the config without rendering", { skip }, () => {
  const m = home();
  const cfg = Buffer.from(JSON.stringify({ name: "Avery Example", email: "avery@example.com", html: "<p>Custom</p>" })).toString("base64url");
  const r = m.run(cfg);
  assert.equal(r.status, 0, r.err);
  assert.ok(!r.log.includes("osascript -l"));
  assert.ok(m.sigs().files[`${sigUuid("avery@example.com")}.mailsignature`].body.includes("<p>Custom</p></body>"));
});

test("--uninstall removes only the installer's signatures, unlocking them; other signatures stay", { skip }, () => {
  const m = home({ icloud: true });
  assert.equal(m.run(encodeSignatureConfig(AVERY)).status, 0);
  assert.equal(m.run(encodeSignatureConfig({ name: "Sam Example", email: "sam@example.org" })).status, 0);
  let r = m.run("--uninstall", encodeSignatureConfig({ name: "Sam Example", email: "sam@example.org" }));
  assert.equal(r.status, 0, r.err);
  assert.ok(!r.log.includes("osascript -l"), "nothing to render");
  assert.deepEqual(m.sigs().all.value.map((e) => e.SignatureUniqueId), [S1, S2, sigUuid("avery@example.com")]);
  r = m.run("--uninstall");
  assert.equal(r.status, 0, r.err);
  for (const dir of [undefined, m.icloudDir]) {
    const s = m.sigs(dir);
    assert.deepEqual(s.all.value.map((e) => e.SignatureUniqueId), [S1, S2], "the decoy named like ours stays");
    assert.deepEqual(Object.keys(s.files).sort(), [`${S1}.mailsignature`, `${S2}.mailsignature`]);
    assert.deepEqual(s.map.value[A1].Signatures, [S1]);
    assert.deepEqual(s.map.value[A2].Signatures, []);
  }
  assert.match(m.run("--uninstall").out, /No Angle signature is installed/);
});

test("clear errors: Mail never set up, no accounts, a bad config, no arguments", { skip }, () => {
  let r = home({ mail: false }).run(encodeSignatureConfig(AVERY));
  assert.equal(r.status, 2);
  assert.match(r.err, /Apple Mail has never been set up on this Mac/);
  assert.ok(!r.log.includes("open -a Mail"), "doesn't touch Mail");
  r = home({ store: false, dirs: [] }).run(encodeSignatureConfig(AVERY));
  assert.equal(r.status, 2);
  assert.match(r.err, /Apple Mail has no accounts yet/);
  r = home().run("not-a-config");
  assert.equal(r.status, 4);
  assert.match(r.err, /copy the command again/);
  r = home().run(encodeSignatureConfig({ name: "No Address" }));
  assert.equal(r.status, 4);
  assert.equal(home().run().status, 2);
  assert.match(home().run("--help").out, /--uninstall/);
});

test("without Full Disk Access it explains how to grant it and opens the setting", { skip: skip || (process.getuid?.() === 0 && "root reads anything") }, () => {
  // macOS denies ~/Library/Mail itself to a terminal without Full Disk Access; a mode-0 directory reads the same.
  for (const dir of ["Mail", "Mail/V10"]) {
    const m = home({ running: true });
    const denied = join(m.lib, dir);
    chmodSync(denied, 0);
    try {
      const r = m.run(encodeSignatureConfig(AVERY));
      assert.equal(r.status, 3, `${dir}: ${r.err}`);
      assert.match(r.err, /Terminal needs Full Disk Access/);
      assert.match(r.log, /open x-apple\.systempreferences:com\.apple\.preference\.security\?Privacy_AllFiles/);
      assert.ok(!r.log.includes("osascript -e"), "Mail is left running");
    } finally {
      chmodSync(denied, 0o755);
    }
    assert.ok(existsSync(join(m.lib, "Mail/V10/MailData/Signatures/AllSignatures.plist")));
  }
});
