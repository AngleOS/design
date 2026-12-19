#!/usr/bin/env python3
"""Keep agent branches off GitHub-hosted runners (projects#1163): a workflow job on a hosted label (`macos-*`,
`ubuntu-*`, `windows-*`) may run only when started by hand (`workflow_dispatch`), on a schedule or a release, or on a
push limited to master/main or tags. A `push` or `pull_request` trigger reaching other branches would spend the org's
included minutes on every agent push: macOS bills them 10×, and with the Actions budget at $0 and its hard stop, the
quota spent stops every hosted job in the private repos (Dependabot, the macOS release builds) until the 1st.
2026-12-10: angle-ai#6385's session pushed `safari-tint-ios.yml` with a `push` trigger on its own branches, a
`macos-26` matrix leg; it ran 10 times (6 failed, 4 were cancelled) and used 2,733 of the month's 3,000 included
minutes.

A job counts as hosted when its `runs-on` names no `self-hosted` label and some label matches HOSTED_LABEL — read
literally, from the job's matrix (`${{ matrix.runner }}`), or from the quoted labels of an expression
(`${{ inputs.mac && 'macos-15' || 'ubuntu-24.04' }}`). A label only known at run time (`fromJSON(needs.x.outputs.y)`,
angle-ai's runner routing) can't be read and isn't flagged. A job whose `if:` holds only on master, a tag or an allowed
event (`github.ref == 'refs/heads/master'`, `github.event_name == 'workflow_dispatch'`, with no `||`) passes too.
Public repos aren't checked: GitHub-hosted runners are free there.

What it can't see: a `runs-on: {group: …}` counts as ours (the org's runner groups are self-hosted today; a group of
GitHub's larger hosted runners would be billed and isn't flagged), and a `workflow_call` trigger counts as loose (the
caller's triggers aren't followed, so a reusable workflow's hosted job is flagged even when only master calls it).

Read by agents/guard.py (it refuses an agent's commit or push that brings such a workflow), the hub's tests/lint.py
(its own workflows, or another repo's with --workflows), and every private repo's CI: `pj forms` copies this file to
`.github/scripts/runner-lint.py` beside templates/workflows/runner-lint.yml. Standard library only, no hub imports.

  python3 runner-lint.py [workflow file or repo dir …]     (default .github/workflows; exit 1 on a finding)
"""
import re, sys
from pathlib import Path

HOSTED_LABEL = re.compile(r"^(ubuntu|macos|windows)-[\w.-]+$", re.I)
ALLOWED_EVENTS = {"workflow_dispatch", "schedule", "release"}
MAIN_BRANCHES = {"master", "main"}
# a job `if:` that confines it to master, a tag or an allowed event
GATE = re.compile(r"github\.ref\s*==\s*'refs/heads/(master|main)'|startsWith\(\s*github\.ref\s*,\s*'refs/tags/|"
                  r"github\.ref_type\s*==\s*'tag'|github\.event_name\s*==\s*'(workflow_dispatch|schedule|release)'")


# ---------------------------------------------------------------- a small YAML reader
# The block YAML workflows are written in, without a YAML library (PyYAML isn't on every host, and it reads the key
# `on` as True): mappings, `- ` lists, flow `[…]` / `{…}`, quoted and plain scalars, block scalars (`run: |`). Every
# scalar stays a string. Anchors, tags and multi-line plain scalars aren't workflow idiom and aren't read.
def _strip_comment(s):
    q, i = None, 0
    while i < len(s):
        c = s[i]
        if q:
            if c == q == "'" and s[i + 1:i + 2] == "'":
                i += 1          # `''` is a quote inside a single-quoted scalar, not its end
            elif c == q:
                q = None
        elif c in "'\"" and (i == 0 or s[i - 1] in " \t[{,:-"):
            q = c
        elif c == "#" and (i == 0 or s[i - 1] in " \t"):
            return s[:i].rstrip()
        i += 1
    return s.rstrip()


def _lines(text):
    """[(line number, indent, text)] of the lines that carry YAML (comments and blank lines dropped), block scalars'
    bodies folded into their key's line as `\0` (read as an empty string)."""
    raw, out, i = text.splitlines(), [], 0
    while i < len(raw):
        s = _strip_comment(raw[i].replace("\t", "  "))
        if s.strip() in ("---", "...") or not s.strip():
            i += 1
            continue
        ind = len(s) - len(s.lstrip(" "))
        if re.search(r"(^|:\s|-\s)[|>][+-]?\d?$", s.strip()):        # `key: |`, `- |`: skip the body
            j = i + 1
            while j < len(raw) and (not raw[j].strip() or len(raw[j]) - len(raw[j].lstrip(" ")) > ind):
                j += 1
            out.append((i + 1, ind, re.sub(r"[|>][+-]?\d?$", "\0", s.strip())))
            i = j
            continue
        out.append((i + 1, ind, s.strip()))
        i += 1
    return out


def _flow(s, k=0):
    """A flow collection or scalar at s[k:] → (value, next k)."""
    while k < len(s) and s[k] == " ":
        k += 1
    if k < len(s) and s[k] in "[{":
        close, items, pairs = "]" if s[k] == "[" else "}", [], {}
        k += 1
        while True:
            while k < len(s) and s[k] in " ,":
                k += 1
            if k >= len(s):
                raise ValueError(f"unclosed flow collection: {s}")
            if s[k] == close:
                return (items if close == "]" else pairs), k + 1
            v, k = _flow(s, k)
            while k < len(s) and s[k] == " ":
                k += 1
            if close == "}" or (k < len(s) and s[k] == ":"):
                if k < len(s) and s[k] == ":":
                    val, k = _flow(s, k + 1)
                else:
                    val = None
                if close == "}":
                    pairs[v] = val
                else:
                    items.append({v: val})
            else:
                items.append(v)
    if k < len(s) and s[k] in "'\"":
        q, j = s[k], k + 1
        while j < len(s):
            if s[j] == q and not (q == "'" and s[j + 1:j + 2] == "'"):
                break
            j += 2 if q == "'" and s[j:j + 2] == "''" else 1
        if j >= len(s):
            raise ValueError(f"unclosed quoted string: {s[k:]}")
        return s[k + 1:j].replace("''", "'") if q == "'" else s[k + 1:j], j + 1
    j, depth = k, 0
    while j < len(s):
        c = s[j]
        if s.startswith("${{", j):
            depth += 1
            j += 3
            continue
        if depth and s.startswith("}}", j):
            depth -= 1
            j += 2
            continue
        if not depth and (c in ",]}" or c == ":" and (j + 1 == len(s) or s[j + 1] == " ")):
            break
        j += 1
    return s[k:j].strip(), j


def _flow_value(text):
    if text == "\0":
        return ""
    if text[:1] in "[{'\"":
        v, k = _flow(text)
        if text[k:].strip():
            raise ValueError(f"after a flow value: {text[k:]!r}")
        return v
    return text


def _key(s):
    """`key: rest` → (key, rest), else None. Keys may be quoted."""
    if s == "-" or s.startswith("- "):
        return None
    m = re.match(r"""^("[^"]*"|'[^']*'|[^'"\[\]{}#,\s][^#]*?)\s*:(?:\s+(.*)|$)""", s)
    return (m.group(1).strip("'\""), (m.group(2) or "").strip()) if m else None


def _depth(t):
    return sum(t.count(c) for c in "[{") - sum(t.count(c) for c in "]}")


def _block(lines, i, ind):
    """The block at lines[i] (indent `ind`) → (value, next i)."""
    if lines[i][2] == "-" or lines[i][2].startswith("- "):
        return _seq(lines, i, ind)
    return _map(lines, i, ind)


def _value(lines, i, ind, rest, seq_ok):
    """A key's or item's value: `rest` on its own line (a flow collection may run on over the next lines), else the
    deeper block from lines[i] (or a `- ` list at the same indent when `seq_ok`) → (value, next i)."""
    if rest:
        if rest[:1] in "[{":
            while _depth(rest) > 0 and i < len(lines):
                rest, i = rest + " " + lines[i][2], i + 1
        return _flow_value(rest), i
    if i < len(lines) and (lines[i][1] > ind or seq_ok and lines[i][1] == ind and
                           (lines[i][2] == "-" or lines[i][2].startswith("- "))):
        return _block(lines, i, lines[i][1])
    return None, i


def _map(lines, i, ind):
    out = {}
    while i < len(lines) and lines[i][1] == ind:
        kv = _key(lines[i][2])
        if not kv:
            raise ValueError(f"line {lines[i][0]}: expected `key:`, got {lines[i][2]!r}")
        out[kv[0]], i = _value(lines, i + 1, ind, kv[1], True)
    if i < len(lines) and lines[i][1] > ind:
        raise ValueError(f"line {lines[i][0]}: unexpected indent")
    return out, i


def _seq(lines, i, ind):
    out = []
    while i < len(lines) and lines[i][1] == ind and (lines[i][2] == "-" or lines[i][2].startswith("- ")):
        n, _, s = lines[i]
        rest = s[1:].lstrip()
        if rest and _key(rest):         # `- key: v` and the keys under it: a mapping at the item's inner indent
            inner, j = ind + len(s) - len(rest), i + 1
            while j < len(lines) and lines[j][1] >= inner:
                j += 1
            v, k = _map([(n, inner, rest)] + lines[i + 1:j], 0, inner)
            out.append(v)
            i = j
            continue
        v, i = _value(lines, i + 1, ind, rest, False)
        out.append(v)
    return out, i


def load(text):
    """A workflow's YAML → dict (every scalar a string). ValueError when it isn't the block YAML this reads."""
    lines = _lines(text)
    if not lines:
        return {}
    v, i = _block(lines, 0, lines[0][1])
    if i < len(lines):
        raise ValueError(f"line {lines[i][0]}: unexpected {lines[i][2]!r}")
    if not isinstance(v, dict):
        raise ValueError("not a mapping")
    return v


# ---------------------------------------------------------------- the check
def _list(v):
    return v if isinstance(v, list) else [] if v is None else [v]


def triggers(doc):
    """{event: its filters (dict) or None} of a workflow's `on:`."""
    on = doc.get("on", doc.get("true"))
    if isinstance(on, str):
        return {on: None}
    if isinstance(on, list):
        return {e: None for e in on if isinstance(e, str)}
    return {k: (v if isinstance(v, dict) else None) for k, v in (on or {}).items()} if isinstance(on, dict) else {}


def _main_only(patterns):
    return bool(patterns) and all(isinstance(p, str) and p in MAIN_BRANCHES for p in patterns)


def loose_triggers(doc):
    """The triggers that can start the workflow somewhere other than master/main or a tag, without a person: every one
    but ALLOWED_EVENTS and a `push` whose `branches` name only master/main (or that pushes tags only)."""
    out = []
    for ev, f in triggers(doc).items():
        if ev in ALLOWED_EVENTS:
            continue
        if ev == "push":
            f = f or {}
            if _main_only(_list(f.get("branches"))):
                continue
            if ({"tags", "tags-ignore"} & set(f)) and not ({"branches", "branches-ignore"} & set(f)):
                continue
            out.append("push" + (f" to {', '.join(map(str, _list(f.get('branches'))))}" if f.get("branches") else ""))
            continue
        out.append(ev)
    return out


def _matrix_values(job, key):
    """The values `matrix.<key>` takes in a job's strategy: its list and each `include` entry's; None when the matrix
    is computed (`${{ fromJSON(…) }}`)."""
    m = (job.get("strategy") or {}).get("matrix") if isinstance(job.get("strategy"), dict) else None
    if isinstance(m, str):
        return None
    if not isinstance(m, dict):
        return []
    vals = []
    v = m.get(key)
    if isinstance(v, str) and "${{" in v:
        return None
    vals += [x for x in _list(v) if isinstance(x, (str, list))]
    for inc in _list(m.get("include")):
        if isinstance(inc, dict) and key in inc:
            vals.append(inc[key])
    return vals


def runner_labels(job):
    """Each label set a job's `runs-on` can take: [[label, …], …]. A set holding None can't be read."""
    ro = job.get("runs-on")
    if isinstance(ro, dict):                      # {group: …, labels: …}: a runner group is ours
        return [["self-hosted"]] if ro.get("group") else [[*map(str, _list(ro.get("labels")))]]
    sets = []
    for v in _list(ro):
        if not isinstance(v, str):
            continue
        exprs = re.findall(r"\$\{\{(.*?)\}\}", v)
        if not exprs:
            sets.append([v])
            continue
        for e in exprs:
            m = re.fullmatch(r"\s*matrix\.([\w-]+)\s*", e)
            if m:
                vals = _matrix_values(job, m.group(1))
                if vals is None or not vals:
                    sets.append([None])
                for x in vals or []:
                    sets.append([*map(str, x)] if isinstance(x, list) else [str(x)])
                continue
            lits = re.findall(r"'([^']*)'", e)    # each quoted label one the expression can pick
            sets += [[x] for x in lits] if lits else [[None]]
    if isinstance(ro, list) and all(isinstance(x, str) and "${{" not in x for x in ro):
        return [list(ro)]                         # one job asks for all of a list's labels at once
    return sets


def hosted(labels):
    """The GitHub-hosted label a label set asks for, None when it's self-hosted, unread, or names none."""
    if "self-hosted" in labels:
        return None
    return next((x for x in labels if isinstance(x, str) and HOSTED_LABEL.match(x)), None)


def _line_of(text, job_id):
    """The line of `job_id`'s key under `jobs:` (1 when it isn't found)."""
    lines, ind = text.splitlines(), None
    start = next((i for i, x in enumerate(lines) if re.match(r"['\"]?jobs['\"]?[ \t]*:[ \t]*(#.*)?$", x)), None)
    for i in range(start + 1, len(lines)) if start is not None else ():
        x = lines[i].replace("\t", "  ")
        if not x.strip() or x.lstrip().startswith("#"):
            continue
        if not x[0].isspace():
            break
        n = len(x) - len(x.lstrip(" "))
        ind = n if ind is None else ind
        if n == ind and re.match(rf"['\"]?{re.escape(job_id)}['\"]?[ \t]*:", x[n:]):
            return i + 1
    return 1


def problems(text):
    """→ [(line, message)] for each job on a GitHub-hosted runner in a workflow that a push or pull request off
    master can start. A file that can't be read as a workflow is one problem."""
    try:
        doc = load(text)
    except (ValueError, IndexError) as e:
        return [(1, f"can't be read as a workflow ({e}), so it can't be checked for GitHub-hosted runners")]
    loose = loose_triggers(doc)
    if not loose:
        return []
    out = []
    for job_id, job in (doc.get("jobs") or {}).items() if isinstance(doc.get("jobs"), dict) else []:
        if not isinstance(job, dict):
            continue
        cond = job.get("if")
        if isinstance(cond, str) and "||" not in cond and GATE.search(cond):
            continue
        label = next((h for s in runner_labels(job) for h in [hosted(s)] if h), None)
        if label:
            out.append((_line_of(text, job_id),
                        f"job `{job_id}` runs on GitHub-hosted `{label}` and the workflow starts on "
                        f"{', '.join(f'`{t}`' for t in loose)}: hosted runners spend the org's included minutes "
                        f"(macOS 10×), so a hosted job runs only from `workflow_dispatch`, `schedule`, `release` or a "
                        f"push to master/tags — not from an agent branch or PR (projects#1163)"))
    return out


def workflow_files(root):
    p = Path(root)
    if p.is_file():
        return [p]
    d = p / ".github/workflows" if (p / ".github/workflows").is_dir() else p
    return sorted(f for f in d.glob("*") if f.suffix in (".yml", ".yaml"))


def main(argv):
    roots = argv or [".github/workflows"]
    files = [f for root in roots for f in workflow_files(root)]
    found = [f"{root}: no such file or directory" for root in roots if not Path(root).exists()]
    found += [] if files or found else [f"{', '.join(roots)}: no workflow file to check"]
    found += [f"{f}:{line}: {msg}" for f in files for line, msg in problems(f.read_text(errors="replace"))]
    for f in found:
        print(f"::error::{f}" if __import__("os").environ.get("GITHUB_ACTIONS") else f)
    if not found:
        print("runner-lint: no hosted job an agent branch can start")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
