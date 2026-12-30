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
`AngleOS/<repo>/.github/scripts/workflow-lint/runnerlint.py`, and a private repo's copy of
templates/workflows/workflow-lint.yml runs it as its last step (projects#2911). Every repo's workflowlint.py beside it
reads YAML through it. Standard library only, no hub imports.

  python3 .github/scripts/workflow-lint/runnerlint.py [workflow file or repo dir …]     (default .github/workflows;
  exit 1 on a finding)
"""
import re, sys
from pathlib import Path

HOSTED_LABEL = re.compile(r"^(ubuntu|macos|windows)-[\w.-]+$", re.I)
ALLOWED_EVENTS = {"workflow_dispatch", "schedule", "release"}
MAIN_BRANCHES = {"master", "main"}
# a job `if:` that confines it to master, a tag or an allowed event
GATE = re.compile(r"github\.ref\s*==\s*'refs/heads/(master|main)'|startsWith\(\s*github\.ref\s*,\s*'refs/tags/|"
                  r"github\.ref_type\s*==\s*'tag'|github\.event_name\s*==\s*'(workflow_dispatch|schedule|release)'")


# ---------------------------------------------------------------- the shared stdlib YAML reader
# One stdlib YAML reader shared across the hub (runnerlint, workflowlint, uploadlint, composelint, agentd's landing
# queue and ci.py, projects#1931); a workflow's triggers, jobs and needs are read through triggers(), filters(), jobs()
# and needs() below (projects#1946) — no PyYAML (not on every host, and it reads the key `on` as True). Covers block mappings
# and sequences, flow `[…]` / `{…}` (single- and multi-line), quoted and plain scalars (including multi-line plain
# continuations), block scalars (`|` / `>`), comments, quoted keys, anchors/aliases (`&`/`*`), `<<` merge keys, and
# tags (`!reset` -> RESET). `typed=False` (default) keeps every scalar a string (workflows); `typed=True` turns
# unquoted booleans/nulls into bool/None (Docker Compose).
# The files it reads are PR-controlled and agentd reads them in-process, so it bounds what aliases can build: every
# `*alias` and `<<` merge copies through _Anchors.copy, which raises ValueError once one load() has copied
# ALIAS_NODES collections and scalars, or ALIAS_BYTES characters of scalars and keys (a copy shares its strings, but
# the checks join and scan them), or a copy nests deeper than MAX_DEPTH; a flow collection (or a run of `!tag`/`&anchor`
# prefixes) or a block mapping/sequence deeper than MAX_DEPTH raises too ("billion laughs": nine lines of ten-alias lists
# would otherwise build 10^9 nodes, projects#3213; 400 nested block mappings hit RecursionError, projects#3254).
ALIAS_NODES = 100_000
ALIAS_BYTES = 1_000_000
MAX_DEPTH = 64


class _Anchors(dict):
    """One document's anchors ({name: value}) and the alias-copy budget its load() has left."""

    def __init__(self):
        super().__init__()
        self.left, self.bytes_left = ALIAS_NODES, ALIAS_BYTES

    def _spend(self, v):
        self.left -= 1
        if self.left < 0:
            raise ValueError(f"aliases expand to more than {ALIAS_NODES} nodes")
        if isinstance(v, str):
            self.bytes_left -= len(v)
        if self.bytes_left < 0:
            raise ValueError(f"aliases expand to more than {ALIAS_BYTES} characters")

    def copy(self, v, depth=0):
        """A deep copy of an anchored value (lists and dicts copied, scalars shared), counted against the budget:
        a node per value, and its characters per string value or key."""
        self._spend(v)
        if not isinstance(v, (list, dict)):
            return v
        if depth >= MAX_DEPTH:
            raise ValueError(f"an alias nests deeper than {MAX_DEPTH} levels")
        if isinstance(v, list):
            return [self.copy(x, depth + 1) for x in v]
        out = {}
        for k, x in v.items():
            if isinstance(k, str):
                self.bytes_left -= len(k)
            out[k] = self.copy(x, depth + 1)
        return out

    def alias(self, name):
        return self.copy(self.get(name))
class _Reset:
    """Sentinel for Docker Compose's `!reset` YAML tag (marks an overlay clearing a base key)."""


RESET = _Reset()
_TAG_RE = re.compile(r"^!([A-Za-z0-9_.-]+)(?:\s+(\S.*))?$", re.S)
_ANCHOR_RE = re.compile(r"^&([A-Za-z0-9_.-]+)(?:\s+(\S.*))?$", re.S)
_ALIAS_RE = re.compile(r"^\*([A-Za-z0-9_.-]+)$")
_BLOCK_SCALAR = re.compile(r"(^|:\s|-\s)(?:(?:![A-Za-z0-9_.-]+|&[A-Za-z0-9_.-]+)\s+)*([|>])[+-]?\d?$")


def _strip_comment(s):
    q, i = None, 0
    while i < len(s):
        c = s[i]
        if q:
            if q == "'" and c == "'" and s[i + 1:i + 2] == "'":
                i += 1          # `''` is a quote inside a single-quoted scalar, not its end
            elif q == '"' and c == "\\" and i + 1 < len(s):
                i += 1
            elif c == q:
                q = None
        elif c in "'\"" and (i == 0 or s[i - 1] in " \t[{,:-"):
            q = c
        elif c == "#" and (i == 0 or s[i - 1] in " \t"):
            return s[:i].rstrip()
        i += 1
    return s.rstrip()


def _unquote(s, q):
    if q == "'":
        return s.replace("''", "'")
    out, i = [], 0
    while i < len(s):
        if s[i] == "\\" and i + 1 < len(s):
            nxt = s[i + 1]
            out.append({"n": "\n", "t": "\t", "r": "\r", "\\": "\\", '"': '"'}.get(nxt, "\\" + nxt))
            i += 2
        else:
            out.append(s[i])
            i += 1
    return "".join(out)


def _scalar(text, typed=False):
    if not typed:
        return text
    if text in ("true", "True", "TRUE"):
        return True
    if text in ("false", "False", "FALSE"):
        return False
    if text in ("null", "Null", "NULL", "~", ""):
        return None
    return text


def _block_body(lines, literal):
    """For `load(exact_blocks=True)`: a block scalar's lines (block indent removed, blank lines as "") as one string,
    as YAML 1.2 reads it (§8.1). `|` keeps every line break, blank lines included. `>` folds the break between two
    lines into a space, keeps each blank line as a line break, and never folds next to a more-indented line (one
    starting with a space or tab), so a `#` comment line and the command after it stay on separate lines. Each line
    keeps its indent past the block's own and its trailing spaces (an escaped `\\ ` is not a continuation). Leading
    and trailing blank lines are dropped."""
    while lines and not lines[-1]:
        lines.pop()
    lines = lines[next((k for k, x in enumerate(lines) if x), len(lines)):]
    if literal:
        return "\n".join(lines)
    out, blanks, prev_more = [], 0, False
    for x in lines:
        if not x:
            blanks += 1
            continue
        more = x.startswith((" ", "\t"))
        if out:
            out.append("\n" * (blanks + 1) if more or prev_more else "\n" * blanks if blanks else " ")
        out.append(x)
        blanks, prev_more = 0, more
    return "".join(out)


def _lines(text, exact_blocks=False):
    """[(line number, indent, text)] of the lines that carry YAML (comments and blank lines dropped), block scalars'
    bodies folded onto their key's line after `\0`: each line stripped and joined by a newline (`|`) or a space
    (`>`), or with `exact_blocks` as YAML joins them (`_block_body`)."""
    raw, out, i = text.splitlines(), [], 0
    while i < len(raw):
        s = _strip_comment(raw[i].replace("\t", "  "))
        st = s.strip()
        if st in ("---", "...") or not st:
            i += 1
            continue
        ind = len(s) - len(s.lstrip(" "))
        m = _BLOCK_SCALAR.search(st)
        if m:                                   # `key: |`, `- run: |`, `key: &anchor >-`: fold the body onto this line
            block_ind = ind + 2 if st.startswith("- ") and m.group(1).startswith(":") else ind
            j = i + 1
            while j < len(raw) and (not raw[j].strip() or
                                    len(raw[j].replace("\t", "  ")) - len(raw[j].replace("\t", "  ").lstrip(" ")) > block_ind):
                j += 1
            if exact_blocks:
                body_lines = raw[i + 1:j]       # YAML indents with spaces; a tab is content
                base = min((len(x) - len(x.lstrip(" ")) for x in body_lines if x.strip()), default=0)
                body = _block_body([x[base:] for x in body_lines], m.group(2) == "|")
            else:
                sep = "\n" if m.group(2) == "|" else " "
                body = sep.join(x.strip() for x in raw[i + 1:j] if x.strip())
            head = st[:m.start(2)].rstrip()
            out.append((i + 1, ind, f"{head} \0{body}" if head else f"\0{body}"))
            i = j
            continue
        out.append((i + 1, ind, st))
        i += 1
    return out


def _merge_into(target, val, anchors):
    """Apply YAML `<<` merge value (dict or list of dicts) into `target` without overwriting existing keys."""
    for src in (val if isinstance(val, list) else [val]):
        if isinstance(src, dict):
            for k, v in src.items():
                if k not in target:
                    target[k] = anchors.copy(v)


def _flow(s, k=0, anchors=None, typed=False, depth=0):
    """A flow collection, tag/anchor/alias, quoted string or plain scalar at s[k:] → (value, next k)."""
    if anchors is None:
        anchors = _Anchors()
    if depth > MAX_DEPTH:
        raise ValueError(f"flow collection nests deeper than {MAX_DEPTH} levels: {s[:80]}")
    while k < len(s) and s[k] == " ":
        k += 1
    if k < len(s) and s[k] in "!&*" and k + 1 < len(s) and s[k + 1] not in " ,]}*!&":
        sigil, end = s[k], k + 1
        while end < len(s) and s[end] not in " ,]}":
            end += 1
        name = s[k + 1:end]
        if sigil == "*":
            return anchors.alias(name), end
        val, nxt = _flow(s, end, anchors, typed, depth + 1)
        if sigil == "&":
            anchors[name] = val
        return (RESET if sigil == "!" and name == "reset" else val), nxt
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
            start = k
            v, k = _flow(s, k, anchors, typed, depth + 1)
            while k < len(s) and s[k] == " ":
                k += 1
            if close == "}" or (k < len(s) and s[k] == ":"):
                val, k = _flow(s, k + 1, anchors, typed, depth + 1) if (k < len(s) and s[k] == ":") else (None, k)
                if close == "}":
                    if v == "<<":
                        _merge_into(pairs, val, anchors)
                    else:
                        pairs[v] = val
                else:
                    items.append({v: val})
            else:
                items.append(v)
            if k == start:      # the other kind's closer (`{a ]}`): nothing read, so stop rather than loop forever
                raise ValueError(f"unexpected {s[k]!r} in flow collection: {s}")
    if k < len(s) and s[k] in "'\"":
        q, j = s[k], k + 1
        while j < len(s):
            if q == '"' and s[j] == "\\" and j + 1 < len(s):
                j += 2
                continue
            if s[j] == q:
                if q == "'" and s[j + 1:j + 2] == "'":
                    j += 2
                    continue
                break
            j += 1
        if j >= len(s):
            raise ValueError(f"unclosed quoted string: {s[k:]}")
        return _unquote(s[k + 1:j], q), j + 1
    j, expr_d, var_d = k, 0, 0
    while j < len(s):
        c = s[j]
        if s.startswith("${{", j):
            expr_d += 1
            j += 3
            continue
        if expr_d and s.startswith("}}", j):
            expr_d -= 1
            j += 2
            continue
        if not expr_d and s.startswith("${", j):
            var_d += 1
            j += 2
            continue
        if not expr_d and var_d and c == "}":
            var_d -= 1
            j += 1
            continue
        if not expr_d and not var_d and (c in ",]}" or c == ":" and (j + 1 == len(s) or s[j + 1] == " ")):
            break
        j += 1
    return _scalar(s[k:j].strip(), typed), j


def _flow_depth(t):
    """Bracket/brace depth outside quotes, `${{ ... }}` expressions and `${...}` substitutions."""
    q, depth, expr_d, var_d, i = None, 0, 0, 0, 0
    while i < len(t):
        c = t[i]
        if q:
            if q == '"' and c == "\\" and i + 1 < len(t):
                i += 2
                continue
            if q == "'" and c == "'" and t[i + 1:i + 2] == "'":
                i += 2
                continue
            if c == q:
                q = None
        elif expr_d:
            if t.startswith("}}", i):
                expr_d -= 1
                i += 2
                continue
        elif t.startswith("${{", i):
            expr_d += 1
            i += 3
            continue
        elif c in "'\"":
            q = c
        elif t.startswith("${", i):
            var_d += 1
            i += 2
            continue
        elif var_d and c == "}":
            var_d -= 1
        elif not var_d:
            if c in "[{":
                depth += 1
            elif c in "]}":
                depth -= 1
        i += 1
    return depth


def _flow_value(text, anchors=None, typed=False):
    if text.startswith("\0"):
        return text[1:]
    anchors = _Anchors() if anchors is None else anchors
    m = _ALIAS_RE.match(text)
    if m:
        return anchors.alias(m.group(1))
    if text[:1] in "[{'\"":
        v, k = _flow(text, 0, anchors, typed)
        if text[k:].strip():
            raise ValueError(f"after a flow value: {text[k:]!r}")
        return v
    return _scalar(text, typed)


def _key(s):
    """`key: rest` → (key, rest), else None. Keys may be quoted."""
    if s == "-" or s.startswith(("- ", "\0")):
        return None
    m = re.match(r"""^("[^"]*"|'[^']*'|[^'"\[\]{}#,\s][^#\n]*?)\s*:(?:\s+(.*)|$)""", s, re.S)
    if not m:
        return None
    raw_k = m.group(1)
    k = _unquote(raw_k[1:-1], raw_k[0]) if raw_k[:1] in "'\"" else raw_k
    return k, (m.group(2) or "").strip()


def _strip_tag_and_anchor(rest):
    """Strip leading `!tag` and/or `&anchor` prefixes from `rest` → (tag, anchor, remainder)."""
    tag = anchor = None
    while rest:
        if rest.startswith("!") and tag is None:
            m = _TAG_RE.match(rest)
            if not m:
                break
            tag, rest = m.group(1), (m.group(2) or "").strip()
        elif rest.startswith("&") and anchor is None:
            m = _ANCHOR_RE.match(rest)
            if not m:
                break
            anchor, rest = m.group(1), (m.group(2) or "").strip()
        else:
            break
    return tag, anchor, rest


def _block(lines, i, ind, anchors, typed, depth=0):
    """The block at lines[i] (indent `ind`, `depth` blocks deep) → (value, next i)."""
    if depth > MAX_DEPTH:
        raise ValueError(f"line {lines[i][0]}: a block nests deeper than {MAX_DEPTH} levels")
    if lines[i][2] == "-" or lines[i][2].startswith("- "):
        return _seq(lines, i, ind, anchors, typed, depth)
    return _map(lines, i, ind, anchors, typed, depth)


def _value(lines, i, ind, rest, seq_ok, anchors, typed, depth):
    """A key's or item's value: `rest` on its own line (a flow collection or plain scalar may run on over the next
    lines), else the deeper block from lines[i] (or a `- ` list at the same indent when `seq_ok`) → (value, next i)."""
    tag, anchor, rest = _strip_tag_and_anchor(rest)
    if rest:
        if rest[:1] in "[{":
            while _flow_depth(rest) > 0 and i < len(lines):
                rest, i = rest + " " + lines[i][2], i + 1
            val = _flow_value(rest, anchors, typed)
        else:
            val = _flow_value(rest, anchors, typed)
            if isinstance(val, str) and not rest.startswith(("\0", "'", '"', "*")):
                while (i < len(lines) and lines[i][1] > ind and not _key(lines[i][2])
                       and lines[i][2] != "-" and not lines[i][2].startswith("- ")):
                    val, i = val + " " + lines[i][2], i + 1
    elif i < len(lines) and (lines[i][1] > ind or seq_ok and lines[i][1] == ind and
                             (lines[i][2] == "-" or lines[i][2].startswith("- "))):
        val, i = _block(lines, i, lines[i][1], anchors, typed, depth + 1)
    else:
        val = None
    if tag == "reset":
        val = RESET
    if anchor is not None:
        anchors[anchor] = val
    return val, i


def _map(lines, i, ind, anchors, typed, depth):
    out, merges = {}, []
    while i < len(lines) and lines[i][1] == ind:
        kv = _key(lines[i][2])
        if not kv:
            raise ValueError(f"line {lines[i][0]}: expected `key:`, got {lines[i][2]!r}")
        v, i = _value(lines, i + 1, ind, kv[1], True, anchors, typed, depth)
        if kv[0] == "<<":
            merges.append(v)
        else:
            out[kv[0]] = v
    if i < len(lines) and lines[i][1] > ind:
        raise ValueError(f"line {lines[i][0]}: unexpected indent")
    for m in merges:
        _merge_into(out, m, anchors)
    return out, i


def _seq(lines, i, ind, anchors, typed, depth):
    out = []
    while i < len(lines) and lines[i][1] == ind and (lines[i][2] == "-" or lines[i][2].startswith("- ")):
        n, _, s = lines[i]
        rest = s[1:].lstrip()
        if rest and _key(rest):         # `- key: v` and the keys under it: a mapping at the item's inner indent
            inner, j = ind + len(s) - len(rest), i + 1
            while j < len(lines) and lines[j][1] >= inner:
                j += 1
            v, _ = _block([(n, inner, rest)] + lines[i + 1:j], 0, inner, anchors, typed, depth + 1)
            out.append(v)
            i = j
            continue
        v, i = _value(lines, i + 1, ind, rest, False, anchors, typed, depth)
        out.append(v)
    return out, i


def load(text, typed=False, exact_blocks=False):
    """YAML mapping → dict (`typed=False`: every scalar a string; `typed=True`: unquoted bool/null converted).
    `exact_blocks=True` reads block scalars as YAML does (relative indents and a folded scalar's blank-line breaks
    kept), for `workflowlint`'s shell reading; the default is the stripped form the guard and its Go port share.
    Raises ValueError when it isn't the YAML subset this reads."""
    lines = _lines(text, exact_blocks)
    if not lines:
        return {}
    v, i = _block(lines, 0, lines[0][1], _Anchors(), typed)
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


def filters(doc, events):
    """triggers(doc), read strictly (agentd's landing chain must not misread what its candidates run): `events`' filters
    as {filter: [patterns]} ({} when bare), every other event None. An `on:` that's missing or empty, or a shape GitHub
    doesn't document — `on:` itself or one of `events`' filters — raises ValueError."""
    on = doc.get("on")
    if on in (None, "", {}, []) or not isinstance(on, (str, list, dict)) \
            or isinstance(on, list) and not all(isinstance(e, str) and e for e in on):
        raise ValueError(f"on: {on!r}")
    out = dict.fromkeys(triggers(doc))
    for ev in [e for e in out if e in events] if isinstance(on, dict) else []:
        val = on[ev]
        if val is not None and val not in ("null", "~") and not isinstance(val, dict):
            raise ValueError(f"on.{ev}: {val!r}")
        out[ev] = {k: _patterns(f"on.{ev}.{k}", fv) for k, fv in (val if isinstance(val, dict) else {}).items()}
    return out


def _patterns(where, v):
    if v is None or isinstance(v, str) or isinstance(v, list) and all(isinstance(x, str) for x in v):
        return _list(v)
    raise ValueError(f"{where}: {v!r}")


def jobs(doc):
    """{job id: its mapping ({} when it has none)} of a workflow's `jobs:`."""
    js = doc.get("jobs")
    return {k: v if isinstance(v, dict) else {} for k, v in js.items()} if isinstance(js, dict) else {}


def needs(job):
    """The job ids a job's `needs:` names: one, a list, or none."""
    return _list(job.get("needs"))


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
    for job_id, job in jobs(doc).items():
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
