"""Workflow rules that hold in every repo, checked once for the fleet instead of by a per-repo test that restates the
YAML (projects#1649). Each rule here replaced such tests: they failed on every legitimate edit to a workflow and caught
nothing this check doesn't catch in every repo at once.

- **A `workflow_run` job runs only on a green run that wasn't a PR's** (`workflow_run`). In a workflow started by `workflow_run`, each
  job with no `needs:` (the jobs that start the run) has an `if:` that checks `github.event.workflow_run.conclusion ==
  'success'` and names the `github.event.workflow_run.event` it runs for (`push`, `workflow_dispatch`, `schedule`),
  never `pull_request`. Without the first, a red `ci` deploys; without the second, a PR's `ci` run deploys the PR's
  unmerged code with the deploy's secrets. One that takes a `workflow_dispatch` run needs the trigger's `branches:` (or
  an `if:` on `github.event.workflow_run.head_branch`): anyone who can push can dispatch `ci` on their own branch. A
  `||` of the `if:` is read on its own, each an `&&` of terms that must include the checks: `a || b` runs the job when
  either holds. A branch with a term `github.event_name == '<another trigger>'` is not read (`workflow_dispatch` by
  hand), and an event term may be a group of `event == '…'` alternatives. What it can't see: a check spelt another way
  (`contains(…)`, a negation) doesn't count, so such an `if:` is refused and takes a `# noqa: workflow_run`; nor does a
  `branches:` filter with a wildcard, or a `head_branch` term other than `== '<branch>'` (or `== github.event.repository.
  default_branch`). A `needs:` job is trusted to be gated by what it needs, unless its `if:` uses `always()` or
  `!cancelled()` (both run it when the gated job was skipped): then each of its `||` branches checks
  `needs.<job>.result == 'success'` (or `'failure'`) of a job in its `needs:` (a group of such checks joined by `||`
  counts), or holds the gate itself. `failure()` is trusted: a skipped job isn't a failed one.
- **A job's `needs.<job>.outputs.<name>` and `steps.<id>` resolve** (`outputs`). GitHub reads a missing one as an empty string, so a
  typo or a renamed output hands the next job nothing and nothing fails (website's ui-coverage comment job). Each
  `needs.<job>` a job reads names a job in its own `needs:`, each `.outputs.<name>` one that job declares (a job that
  calls a reusable workflow isn't read for its outputs), and each `steps.<id>` a step `id:` in the same job.
- **A job that checks its repo out can read it** (`checkout`). A `permissions:` mapping (the job's, else the workflow's) without
  `contents: read` or `write` leaves the token unable to clone: `actions/checkout` fails with "repository not found"
  (website's ui-coverage-comment, run 48509029675). A checkout of another `repository:` or with its own `token:` is
  not read.
- **Every job's token has `permissions:`, and no `write` it doesn't use** (`permissions`, projects#1762). The workflow
  sets `permissions:` (or each job does): a mapping of scopes, `{}` or `read-all`, never `write-all` or another
  scalar; a scope a job gets `write` for (its own or the workflow's)
  is used: by an action other than _READ_ONLY_ACTION (checkout, setup-*, cache, the artifact actions), which may take
  the token itself, or by a step handed `github.token` / `secrets.GITHUB_TOKEN`; `contents` also by a `run:` after a
  checkout that keeps its credentials (a `git push`), `id-token` by any step. What it can't see: which scope a script
  or an action uses, so any of them counts for every scope. A job that calls a reusable workflow isn't read.
- **React Doctor never fails CI** (`react_doctor`). A step that runs `react-doctor` (an `npx`/`pnpm dlx` command, or a
  `uses:` of its action) sets `continue-on-error: true`, or its job does, or its `run:` ends on `|| true` (`|| exit 0`,
  `|| :`; one earlier in it guards another command): its findings are advice for the PR's summary, and a red step fails `ci-ok`.
- **A job a pull request runs reads no secret** (`pr_secrets`). In a workflow on `pull_request` (or
  `pull_request_target`), a job the PR's run can start reads no `secrets.<X>` but PR_SECRETS (the token, and the R2
  artifact store's keys every repo's PR CI uses, projects#1674), and passes no `secrets: inherit`: the PR's code runs
  in it, so a secret there is anyone's who can push a branch, an agent's included. Out of the PR's run: a job whose
  `if:` is false on a PR, or that needs one without `always()`/`!cancelled()`; a step whose `if:` is; a `||` branch of
  an expression with such an `&&` term (`startsWith(github.ref, 'refs/tags/v') && secrets.KEY || ''`). Such a term is
  `github.event_name` another event (`== 'push'`, `!= 'pull_request'`), a tag's `github.ref` (`startsWith(github.ref,
  'refs/tags/')`, `github.ref_type == 'tag'`), or a branch's (`== 'refs/heads/…'`, not for `pull_request_target`, whose
  run has the base's ref). A `secrets.<X> != ''` (whether it's set) isn't a read. Never an `env.<X>`, even one the
  workflow sets from such a check, nor a step output: any earlier step of the job, the PR's code, can rewrite
  `env.<X>` through `$GITHUB_ENV` (angle-ai#6797's review), so restate the event or ref in the gate itself.

A `# noqa: <rule> <reason>` on a job's key line, or in the comment lines right above it, exempts that job from the
rules it names (RULES) and no other: angle-ai's desktop-nightly-report reads the nightly run whether it passed or not
(`# noqa: the fleet's workflow_run gate`, angle-ai#6759) and keeps the others. A bare `# noqa`, or one that names rules
but no reason, exempts nothing (D-20261219-1762-delegated).

Also `.github/dependabot.yml`: no `registries:` entry for packages.anglehq.net (`dependabot_problems`; the org-level
registry serves it to every repo's Dependabot, and an inline one fails GitHub's validation, filmkit#201), and **every
directory with a file Dependabot updates has an update** (`dependabot_coverage`, projects#1762): each directory holding
a MANIFESTS file (a lockfile, a Dockerfile, a compose file) is named by the `directory:` or `directories:` (globs as
Dependabot reads them) of an update of an ecosystem that reads it, so a new app's lockfile or image isn't left on the
versions it shipped with. Submodules, `node_modules`, `vendor`, `testdata` and `fixtures` aren't read; a directory left
out on purpose is named in `# noqa: dependabot /<dir> <reason>` (anywhere in the file), which covers those below it:
the `/…` words right after `dependabot` are its directories, not a path in the reason, and `/` is the root alone.

Where it runs: every repo's CI on a PR that touches its workflows or dependabot.yml (`pj forms` copies this file and
runnerlint.py to .github/scripts/workflow-lint/ beside templates/workflows/workflow-lint.yml), agents/guard.py on an
agent's commit or push, `pj audit` (lib/angleops/repoaudit.py: CHECKS, and `dependabot`, `dependabot_coverage`) over
every hub repo after the merge, and tests/lint.py over the hub's own (or another repo's with --workflows). Standard library and
runnerlint's YAML reader only.

  python3 .github/scripts/workflow-lint/workflowlint.py [repo dir, workflow file or dependabot.yml …]

A path that doesn't exist, or a run that finds nothing to check, fails.
"""
import os, re, sys
from pathlib import Path

try:
    from angleops import runnerlint
except ImportError:     # the copy `pj forms` puts in a repo's .github/scripts/workflow-lint/, beside runnerlint.py
    import runnerlint

RULES = ("workflow_run", "outputs", "checkout", "permissions", "react_doctor", "pr_secrets")
# the `pj audit` check (lib/angleops/repoaudit.py) each rule reports under
CHECKS = {"workflow_run": "workflow_rules", "outputs": "workflow_rules", "checkout": "workflow_rules",
          "permissions": "token_permissions", "react_doctor": "react_doctor", "pr_secrets": "pr_secrets"}
NOQA = re.compile(r"#\s*noqa\b:?(.*)")
_BLOCK = re.compile(r"(^|:\s|-\s)([|>])[+-]?\d?$")
_EXPR = re.compile(r"\$\{\{(.*?)\}\}", re.S)
_NEEDS = re.compile(r"\bneeds\.([A-Za-z_][\w-]*)(?:\.outputs\.([A-Za-z_][\w-]*))?")
_STEPS = re.compile(r"\bsteps\.([A-Za-z_][\w-]*)\.")
# an `if:` that runs the job even when a job it needs was skipped
_UNGATED = re.compile(r"\balways\(\)|!\s*cancelled\(\)")
_CONCLUSION = re.compile(r"github\.event\.workflow_run\.conclusion\s*==\s*'success'")
_RUN_EVENT = re.compile(r"github\.event\.workflow_run\.event\s*==\s*'([\w-]+)'")
_OTHER_TRIGGER = re.compile(r"github\.event_name\s*==\s*'(?!workflow_run')[\w-]+'")
_HEAD_BRANCH = re.compile(r"github\.event\.workflow_run\.head_branch\s*==\s*"
                          r"(?:'[^'*?\[\]]+'|github\.event\.repository\.default_branch)")
_NEEDS_RESULT = re.compile(r"needs\.([A-Za-z_][\w-]*)\.result\s*==\s*'(?:success|failure)'")
_GLOB = re.compile(r"[*?\[\]!]")
DEPENDABOT = ("dependabot.yml", "dependabot.yaml")
_REGISTRY_HOST = re.compile(r"packages\.anglehq\.net")
_CHECKOUT = re.compile(r"^actions/checkout@")
_TOKEN = re.compile(r"\b(?:github\.token|secrets\.GITHUB_TOKEN)\b")
# actions that never use the job's token for a write: what a job running only these (and `run:` steps that aren't handed
# the token) is granted `write` for goes unused
_READ_ONLY_ACTION = re.compile(r"^(?:actions/(?:checkout|setup-[\w-]+|cache(?:/[\w-]+)?|upload-artifact|download-artifact)"
                               r"|AngleOS/infra/\.github/actions/(?:upload|download)-artifact)@")
# React Doctor run through a package runner (`npx --yes react-doctor@0.9.23 .`): not a path or a word in another
# command (angle-ai's area filter `match react-doctor doctor.config.json`)
_DOCTOR = re.compile(r"(?<![\w-])(?:npx|bunx|pnpm\s+(?:dlx|exec)|yarn\s+dlx|npm\s+exec)(?:\s+-[-\w]+(?:=\S+)?)*"
                     r"\s+(?:--\s+)?react-doctor(?:@[\w.^~-]+)?(?=\s|$|[;&|)])")
# the end of a `run:` that can't fail: `|| true`, `|| exit 0` or `|| :` on its last command (an earlier one's guards
# only that command)
_EXIT_0 = re.compile(r"\|\|\s*(?:true|exit\s+0|:)\s*$")
PR_EVENTS = ("pull_request", "pull_request_target")
# the secrets a pull request's job may read: the token, and the R2 artifact store's keys (AngleOS/infra's upload- and
# download-artifact actions, projects#1674), which every repo's PR CI uses for its artifacts
PR_SECRETS = {"GITHUB_TOKEN", "ARTIFACTS_R2_ACCESS_KEY_ID", "ARTIFACTS_R2_SECRET_ACCESS_KEY", "ARTIFACTS_SIGNING_KEY"}
_SECRET = re.compile(r"\bsecrets\.([A-Za-z_]\w*)")
_SECRET_SET = re.compile(r"\bsecrets\.\w+\s*[!=]=\s*''|''\s*[!=]=\s*secrets\.\w+")


def inline_block_scalars(text):
    """`text` with each block scalar (`if: >-`, `run: |`) on its key's line as one single-quoted scalar, its body's
    lines left blank, so runnerlint.load reads the body and every line keeps its number."""
    raw, out, i = text.splitlines(), [], 0
    while i < len(raw):
        line = raw[i]
        s = runnerlint._strip_comment(line.replace("\t", "  "))
        m = _BLOCK.search(s.strip())
        if not m or not s.strip():
            out.append(line)
            i += 1
            continue
        ind, j = len(s) - len(s.lstrip(" ")), i + 1
        if s.strip().startswith("- ") and m.group(1).startswith(":"):
            ind += 2        # `- run: |`: the item's other keys sit at `run`'s column and end the scalar
        while j < len(raw) and (not raw[j].strip() or len(raw[j]) - len(raw[j].lstrip(" ")) > ind):
            j += 1
        body = " ".join(x.strip() for x in raw[i + 1:j] if x.strip())
        head = s[:len(s) - len(s.strip().split()[-1])].rstrip()
        out.append(f"{head} '{body.replace(chr(39), chr(39) * 2)}'")
        out.extend([""] * (j - i - 1))
        i = j
    return "\n".join(out) + ("\n" if text.endswith("\n") else "")


def _strings(v):
    """Every string inside `v`."""
    if isinstance(v, str):
        yield v
    elif isinstance(v, dict):
        for x in v.values():
            yield from _strings(x)
    elif isinstance(v, list):
        for x in v:
            yield from _strings(x)


def _exprs(job):
    """The expression text a job holds: what's inside each `${{ }}`, and each `if:` (job or step) whole."""
    out = [e for s in _strings(job) for e in _EXPR.findall(s)]
    conds = [job.get("if")] + [s.get("if") for s in _steps(job)]
    return out + [c for c in conds if isinstance(c, str)]


def _steps(job):
    st = job.get("steps")
    return [s for s in st if isinstance(s, dict)] if isinstance(st, list) else []


def _exempt(text, job_id):
    """The RULES a `# noqa: <rule>` on the job's key line, or in the comment lines right above it, names."""
    raw = text.splitlines()
    n = runnerlint._line_of(text, job_id)
    top = n - 1
    while top > 0 and raw[top - 1].lstrip().startswith("#"):
        top -= 1
    said = " ".join(m.group(1) for x in raw[top:n] for m in [NOQA.search(x)] if m)
    named = {r for r in RULES if re.search(rf"(?<![\w.]){r}(?![\w.])", said)}
    return named if _reason(said, named) else set()


def _reason(said, named):
    """Whether a `# noqa:` says why, past the rules (and the directories) it names: one that doesn't exempts nothing."""
    rest = re.sub(r"(?<![\w.])(?:" + "|".join(map(re.escape, named | {"dependabot"})) + r")(?![\w.])", " ", said)
    return bool(re.search(r"[A-Za-z]{2}", re.sub(r"(?<!\S)/\S*", " ", rest)))


def _split(expr, op):
    """`expr`'s terms joined by `op` (`||`, `&&`) outside parentheses and quoted strings."""
    out, depth, quoted, start, i = [], 0, False, 0, 0
    while i < len(expr):
        c = expr[i]
        if c == "'":
            quoted = not quoted
        elif not quoted and c == "(":
            depth += 1
        elif not quoted and c == ")":
            depth -= 1
        elif not quoted and depth == 0 and expr.startswith(op, i):
            out.append(expr[start:i])
            start = i = i + len(op)
            continue
        i += 1
    return out + [expr[start:]]


def _unwrap(expr):
    """`expr` without its `${{ }}` and the parentheses around all of it."""
    e = expr.strip()
    m = re.fullmatch(r"\$\{\{(.*)\}\}", e, re.S)
    e = m.group(1).strip() if m else e
    while e.startswith("(") and e.endswith(")") and _balanced(e[1:-1]):
        e = e[1:-1].strip()
    return e


def _balanced(expr):
    depth, quoted = 0, False
    for c in expr:
        if c == "'":
            quoted = not quoted
        elif not quoted:
            depth += {"(": 1, ")": -1}.get(c, 0)
            if depth < 0:
                return False
    return depth == 0


def _branches(cond):
    """The `||` branches of `cond`, nested ones flattened: [[`&&` term, …], …]."""
    e = _unwrap(cond)
    parts = _split(e, "||")
    if len(parts) > 1:
        return [b for p in parts for b in _branches(p)]
    return [[_unwrap(t) for t in _split(e, "&&")]]


def _all_alts(term, pattern):
    """The `||` alternatives of `term`, when every one fullmatches `pattern`; else []."""
    alts = [_unwrap(a) for a in _split(term, "||")]
    return alts if all(pattern.fullmatch(a) for a in alts) else []


def _needs_gated(cond, needs):
    """Whether every `||` branch of an `always()`/`!cancelled()` job's `if:` that a `workflow_run` reaches checks a
    `needs.<job>.result` of a job in its `needs:` (`== 'success'` or `'failure'`: a skipped job is neither)."""
    return all(any(_OTHER_TRIGGER.fullmatch(t) for t in terms)
               or any((alts := _all_alts(t, _NEEDS_RESULT)) and all(_NEEDS_RESULT.fullmatch(a).group(1) in needs
                                                                     for a in alts) for t in terms)
               for terms in _branches(cond))


def _gate(job_id, job, label, branches):
    """A `workflow_run` workflow's job with no `needs:`: why its `if:` doesn't confine it to a green run of an event
    other than a pull request, or None."""
    cond = job.get("if") if isinstance(job.get("if"), str) else ""
    for terms in _branches(cond):
        if any(_OTHER_TRIGGER.fullmatch(t) for t in terms):
            continue        # reached by another trigger only: `github.event_name == 'workflow_dispatch' && …`
        why = _branch_gate(terms, branches)
        if why:
            branch = " && ".join(terms)
            where = "its `if:`" if len(_branches(cond)) == 1 else f"its `if:` branch `{branch}`"
            return f"{label} starts a `workflow_run` workflow: {where} must {'; and '.join(why)}"
    return None


def _branch_gate(terms, branches):
    """Why one `||` branch (its `&&` terms) doesn't confine the job to a green non-PR run, as a list."""
    events = [e for t in terms for a in _all_alts(t, _RUN_EVENT) for e in _RUN_EVENT.findall(a)]
    why = []
    if not any(_CONCLUSION.fullmatch(t) for t in terms):
        why.append("check `github.event.workflow_run.conclusion == 'success'` (else a red run goes on)")
    if not events:
        why.append("name the `github.event.workflow_run.event` it runs for, `push` or `workflow_dispatch` (else a "
                   "PR's run goes on with this workflow's secrets)")
    elif any(e.startswith("pull_request") for e in events):
        why.append(f"never run for a `{next(e for e in events if e.startswith('pull_request'))}` run (its code isn't "
                   f"merged, and this workflow has the default branch's secrets)")
    if "workflow_dispatch" in events and not branches and not any(_all_alts(t, _HEAD_BRANCH) for t in terms):
        why.append("check `github.event.workflow_run.head_branch == '<branch>'`, or the trigger set `branches:` "
                   "without a wildcard, since it takes a dispatched run (`ci` can be dispatched on any branch)")
    return why


def _checkout_problem(job, doc, label):
    perms = job["permissions"] if "permissions" in job else doc.get("permissions")
    if not isinstance(perms, dict) or str(perms.get("contents", "")).strip() in ("read", "write"):
        return None
    for s in _steps(job):
        w = s.get("with") if isinstance(s.get("with"), dict) else {}
        repo = str(w.get("repository") or "").replace(" ", "")
        if (_CHECKOUT.match(str(s.get("uses") or "")) and not w.get("token")
                and repo in ("", "${{github.repository}}")):
            return (f"{label} checks the repo out, but its `permissions:` grant no `contents: read`: the token can't "
                    f"clone it (checkout fails with \"repository not found\")")
    return None


def _token_used(job, doc, scope):
    """Whether something in `job` can use its token's `<scope>: write`: an action that isn't read-only (it may take the
    token itself), the token handed to a step (`github.token`, `secrets.GITHUB_TOKEN`), and for `contents` a checkout
    that keeps its credentials for a later `run:` (a `git push`), for `id-token` any step (an OIDC request)."""
    steps = _steps(job)
    uses = [str(s.get("uses") or "") for s in steps]
    if any(u and not _READ_ONLY_ACTION.match(u) for u in uses):
        return True
    if any(_TOKEN.search(e) for e in _exprs(job) + [e for x in _strings(doc.get("env")) for e in _EXPR.findall(x)]):
        return True
    runs = any("run" in s for s in steps)
    if scope == "id-token":
        return runs
    return scope == "contents" and runs and any(
        _CHECKOUT.match(u) and str((s.get("with") if isinstance(s.get("with"), dict) else {})
                                   .get("persist-credentials", "")).strip().lower() != "false"
        for s, u in zip(steps, uses))


def _permissions_problem(job, doc, label):
    if "permissions" not in job and "permissions" not in doc:
        return (f"{label} has no `permissions:`, nor has the workflow: its token gets the repo's default scopes (write "
                f"to all of them on an older repo); set the workflow's `permissions:` to what its jobs use")
    perms = job["permissions"] if "permissions" in job else doc["permissions"]
    if isinstance(perms, str) and perms.strip() == "write-all":
        return f"{label} gets `permissions: write-all`: name the scopes it writes, the rest `read` or none"
    if isinstance(perms, str) and perms.strip() == "read-all":
        return None
    if not isinstance(perms, dict):
        return (f"{label} gets a `permissions:` that isn't a mapping of scopes, `{{}}` or `read-all` ({perms!r}): name "
                f"the scopes it needs")
    if "uses" in job:
        return None     # a reusable workflow's caller: what the called jobs use isn't read here
    unused = [k for k, v in perms.items() if str(v).strip() == "write" and not _token_used(job, doc, k)]
    if not unused:
        return None
    return (f"{label} gets `{'`, `'.join(f'{k}: write' for k in unused)}` it doesn't use: no step in it runs an action "
            f"that may write with the token or is handed `github.token`{', and no checkout keeps its credentials for a `run:`' if 'contents' in unused else ''}"
            f". Grant `read` (or nothing) instead, in the job's own `permissions:` when another job needs the write")


def _doctor_problem(job, label):
    """A React Doctor step that can fail its job: neither it nor the job sets `continue-on-error: true`, and its `run:`
    doesn't end on `|| true` (or `|| exit 0`): an `|| true` earlier in it, or in a comment before its last line, guards
    something else."""
    for s in _steps(job):
        run, uses = str(s.get("run") or ""), str(s.get("uses") or "").split("@")[0]
        if not (_DOCTOR.search(run) or re.search(r"(?<![\w-])react-doctor(?![\w-])", uses)):
            continue
        if any(str(x.get("continue-on-error", "")).strip().lower() == "true" for x in (s, job)) or _EXIT_0.search(run.strip()):
            continue
        return (f"{label} runs React Doctor in a step that can fail: give it `continue-on-error: true` (or end the "
                f"`run:` on `|| true`, after its last command). Its findings are advice for the PR's summary, and a red step fails `ci-ok`")
    return None


def _term_off_prs(term, prs):
    """Whether one `&&` term is false on every pull request event in `prs`."""
    t = _unwrap(term)
    if len(_split(t, "||")) > 1:
        return _off_prs(t, prs)
    if m := re.fullmatch(r"github\.event_name\s*(==|!=)\s*'([\w-]+)'", t):
        return m.group(2) not in prs if m.group(1) == "==" else set(prs) == {m.group(2)}
    if re.fullmatch(r"startsWith\(\s*github\.ref\s*,\s*'refs/tags/[^']*'\s*\)|github\.ref\s*==\s*'refs/tags/[^']*'|"
                    r"github\.ref_type\s*==\s*'tag'", t):
        return True
    if re.fullmatch(r"github\.ref\s*==\s*'refs/heads/[^']*'|startsWith\(\s*github\.ref\s*,\s*'refs/heads/[^']*'\s*\)", t):
        return set(prs) == {"pull_request"}      # a pull_request_target run has the base branch's ref
    return False


def _off_prs(cond, prs):
    """Whether `cond` (an `if:` or an expression) is false on a pull request: each of its `||` branches has an `&&` term
    that is (`github.event_name` another event, a tag's or a branch's `github.ref`)."""
    return all(any(_term_off_prs(t, prs) for t in terms) for terms in _branches(cond))


def _secret_reads(v, prs):
    """The `secrets.<X>` each `${{ }}` in `v` reads on a pull request: those in a `||` branch that isn't off PRs, a
    `secrets.<X> != ''` (whether one is set) aside."""
    out = set()
    for e in (e for x in _strings(v) for e in _EXPR.findall(x)):
        for terms in _branches(e):
            if not any(_term_off_prs(t, prs) for t in terms):
                out |= {n for t in terms for n in _SECRET.findall(_SECRET_SET.sub("", t))}
    return out


def _pr_reached(jobs, prs):
    """The jobs a pull request's run can start: a job whose `if:` is off PRs isn't, nor one that needs such a job
    without `always()`/`!cancelled()`."""
    memo = {}

    def reached(jid, seen=()):
        if jid not in memo:
            job = jobs.get(jid) if isinstance(jobs.get(jid), dict) else {}
            cond = job.get("if") if isinstance(job.get("if"), str) else ""
            memo[jid] = not (cond and _off_prs(cond, prs)) and (
                bool(cond and _UNGATED.search(cond))
                or all(reached(n, seen + (jid,)) for n in runnerlint._list(job.get("needs")) if n not in seen))
        return memo[jid]
    return {jid for jid in jobs if reached(jid)}


def _secrets_problem(job, doc, label, prs):
    names = _secret_reads(doc.get("env") or {}, prs)
    names |= _secret_reads({k: v for k, v in job.items() if k != "steps"}, prs)
    for s in _steps(job):
        cond = s.get("if") if isinstance(s.get("if"), str) else ""
        if not (cond and _off_prs(cond, prs)):
            names |= _secret_reads(s, prs)
    names -= PR_SECRETS
    event = "`, `".join(prs)
    if str(job.get("secrets", "")).strip() == "inherit":
        return (f"{label} runs on `{event}` and passes `secrets: inherit`: the workflow it calls gets every secret, "
                f"with the PR's code. Pass only the ones it needs (a PR's job may have {_pr_secrets()})")
    if not names:
        return None
    return (f"{label} runs on `{event}` and reads `{'`, `'.join(f'secrets.{n}' for n in sorted(names))}`: the PR's "
            f"code runs there, so whoever can push a branch (an agent too) can read it. Keep it out of the PR's run: an "
            f"`if:` on the job or step, or an expression term, that's false on a PR (`github.event_name != "
            f"'pull_request'`, a tag or `refs/heads/` `github.ref`; not an `env.<X>`, which an earlier step can rewrite "
            f"through `$GITHUB_ENV`); a PR's job may have {_pr_secrets()}")


def _pr_secrets():
    return ", ".join(f"`secrets.{n}`" for n in sorted(PR_SECRETS))


def findings(text):
    """→ [(line, rule, message)] for each job that breaks a rule above (rule None: a workflow that can't be read)."""
    try:
        doc = runnerlint.load(inline_block_scalars(text))
    except (ValueError, IndexError) as e:
        return [(1, None, f"can't be read as a workflow ({e}), so its jobs can't be checked")]
    jobs = doc.get("jobs") if isinstance(doc.get("jobs"), dict) else {}
    on = runnerlint.triggers(doc)
    filters = runnerlint._list((on.get("workflow_run") or {}).get("branches"))
    on_run, branches = "workflow_run" in on, bool(filters) and not any(_GLOB.search(str(b)) for b in filters)
    prs = tuple(e for e in PR_EVENTS if e in on)
    reached = _pr_reached(jobs, prs) if prs else set()
    out = []
    for jid, job in jobs.items():
        if not isinstance(job, dict):
            continue
        exempt = _exempt(text, jid)
        line, label, needs = runnerlint._line_of(text, jid), f"job `{jid}`", runnerlint._list(job.get("needs"))
        cond = job.get("if") if isinstance(job.get("if"), str) else ""
        ungated = bool(needs) and bool(_UNGATED.search(cond)) and not _needs_gated(cond, needs)
        if "workflow_run" not in exempt and on_run and (not needs or ungated):
            why = _gate(jid, job, label, branches)
            if why and needs:
                why = (f"{label} runs on `always()`/`!cancelled()` even when the job it needs was skipped: every "
                       f"branch of its `if:` must check `needs.<job>.result == 'success'` (or `'failure'`) of a job "
                       f"in its `needs:`, or hold the gate itself — {why.split(': ', 1)[1]}")
            if why:
                out.append((line, "workflow_run", why))
        exprs = _exprs(job) if "outputs" not in exempt else []
        for other, output in sorted({m for e in exprs for m in _NEEDS.findall(e)}):
            if other not in needs:
                out.append((line, "outputs", f"{label} reads `needs.{other}` without `{other}` in its `needs:` "
                                             f"(GitHub reads it as empty)"))
            elif output and isinstance(jobs.get(other), dict) and "uses" not in jobs[other]:
                declared = jobs[other].get("outputs") if isinstance(jobs[other].get("outputs"), dict) else {}
                if output not in declared:
                    out.append((line, "outputs", f"{label} reads `needs.{other}.outputs.{output}`, which `{other}` "
                                                 f"doesn't declare (GitHub reads it as empty)"))
        ids = {s.get("id") for s in _steps(job)}
        for sid in sorted({m for e in exprs for m in _STEPS.findall(e)} - ids):
            out.append((line, "outputs", f"{label} reads `steps.{sid}`, but no step in it has `id: {sid}` (GitHub "
                                         f"reads it as empty)"))
        for rule, check in (("checkout", lambda: _checkout_problem(job, doc, label)),
                            ("permissions", lambda: _permissions_problem(job, doc, label)),
                            ("react_doctor", lambda: _doctor_problem(job, label)),
                            ("pr_secrets", lambda: _secrets_problem(job, doc, label, prs) if jid in reached else None)):
            why = check() if rule not in exempt else None
            if why:
                out.append((line, rule, why))
    return out


def problems(text):
    """→ [(line, message)] for each job that breaks a rule above. A workflow that can't be read is one problem."""
    return [(line, msg) for line, _, msg in findings(text)]


def dependabot_problems(text):
    """→ [(line, message)] for each line of a dependabot.yml's top-level `registries:` that names packages.anglehq.net."""
    out, inside = [], False
    for n, line in enumerate(text.splitlines(), 1):
        if line.strip() and not line[0].isspace() and not line.lstrip().startswith("#"):
            inside = line.startswith("registries:")
        if inside and _REGISTRY_HOST.search(runnerlint._strip_comment(line)):
            out.append((n, "`registries:` names packages.anglehq.net: drop it, the org-level registry serves it to "
                           "every repo's Dependabot, and an inline one fails GitHub's validation (filmkit#201)"))
    return out


# the files Dependabot updates (lockfiles, and the container files it bumps images in) → the `package-ecosystem`s that
# read each: a directory holding one needs an update of one of them
MANIFESTS = (
    (re.compile(r"package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock"), ("npm",)),
    (re.compile(r"bun\.lockb?"), ("bun", "npm")),
    (re.compile(r"go\.sum"), ("gomod",)),
    (re.compile(r"Cargo\.lock"), ("cargo",)),
    (re.compile(r"Pipfile\.lock|poetry\.lock|pdm\.lock"), ("pip",)),
    (re.compile(r"uv\.lock"), ("uv", "pip")),
    (re.compile(r"Gemfile\.lock"), ("bundler",)),
    (re.compile(r"composer\.lock"), ("composer",)),
    (re.compile(r"\.terraform\.lock\.hcl"), ("terraform",)),
    (re.compile(r"pubspec\.lock"), ("pub",)),
    (re.compile(r"mix\.lock"), ("mix",)),
    (re.compile(r"(?!.*\.dockerignore$)(?:[\w.-]+\.)?(?:Dockerfile|Containerfile)(?:\.[\w.-]+)?"), ("docker",)),
    (re.compile(r"(?:docker-)?compose(?:\.[\w-]+)*\.ya?ml"), ("docker-compose",)),
)
# directories whose files aren't the repo's dependencies: installed or vendored code, and test inputs
_NOT_DEPS = {".git", "node_modules", "vendor", "third_party", "testdata", "fixtures", "__fixtures__", ".venv", "venv"}
_DIR_NOQA = re.compile(r"#\s*noqa:?\s*dependabot\b(.*)")


def repo_manifests(root):
    """{(directory, ecosystems): [file, …]}: each directory under `root` (as Dependabot names it, `/` the root) holding a
    file of MANIFESTS, the ecosystems that would update it, and those files. Submodules (their own repos) and _NOT_DEPS
    aren't read."""
    out, root = {}, Path(root)
    for d, subs, files in os.walk(root):
        subs[:] = sorted(x for x in subs if x not in _NOT_DEPS and not (Path(d) / x / ".git").exists())   # a submodule
        rel = "/" + Path(d).relative_to(root).as_posix().strip("/")
        rel = "/" if rel == "/." else rel       # the root; `.github` keeps its dot
        if rel == "/.github/workflows":
            continue
        for f in sorted(files):
            for pattern, ecos in MANIFESTS:
                if pattern.fullmatch(f):
                    out.setdefault((rel.rstrip("/") or "/", ecos), []).append(f)
    return out


def _dir_pattern(d):
    """A Dependabot `directory`/`directories` entry (`*` one level, `**` any) as a regex over `/a/b`."""
    d = "/" + str(d).strip().strip("/")
    parts = [".*" if x == "**" else "[^/]*".join(map(re.escape, x.split("*"))) for x in d.strip("/").split("/") if x]
    return re.compile("/" + "/".join(parts) if parts else "/").pattern.replace("/.*", "(?:/.*)?")


def _noqa_dirs(said):
    """The directories a `# noqa: dependabot /<dir> … <reason>` exempts: the `/…` words right after `dependabot`, up to
    the first other word or one ending in `:`; none when what follows them gives no reason. A path in the reason isn't
    one (projects#1768's review)."""
    dirs, words = [], said.removeprefix(":").split()     # `# noqa: dependabot: /<dir> …` too
    for i, w in enumerate(words):
        if not w.startswith("/"):
            break
        dirs.append(w.rstrip(":,;").rstrip("/") or "/")
        if w.endswith(":"):
            i += 1
            break
    else:
        i = len(words)
    return dirs if dirs and _reason(" ".join(words[i:]), set()) else []


def dependabot_coverage(text, root):
    """→ [(line, message)] for each directory of `root` with a file of MANIFESTS no `updates:` entry of its ecosystem
    names (`directory:` or `directories:`, globs read as Dependabot reads them). `# noqa: dependabot /<dir> … <reason>`
    anywhere in the file leaves those directories, and those below them, out; `/` is the root's files alone."""
    try:
        doc = runnerlint.load(inline_block_scalars(text))
    except (ValueError, IndexError) as e:
        return [(1, f"can't be read ({e}), so what it covers can't be checked")]
    covered = []
    for u in runnerlint._list(doc.get("updates")):
        if isinstance(u, dict):
            dirs = runnerlint._list(u.get("directories")) + runnerlint._list(u.get("directory"))
            covered += [(str(u.get("package-ecosystem", "")).strip(), _dir_pattern(d)) for d in dirs]
    exempt = [d for m in map(_DIR_NOQA.search, text.splitlines()) if m for d in _noqa_dirs(m.group(1))]
    line = next((n for n, x in enumerate(text.splitlines(), 1) if x.startswith("updates:")), 1)
    out = []
    for (d, ecos), files in sorted(repo_manifests(root).items()):
        if any(d == x or (x != "/" and d.startswith(x + "/")) for x in exempt):
            continue
        if not any(e in ecos and re.fullmatch(p, d) for e, p in covered):
            out.append((line, f"`{d}` has {', '.join(f'`{f}`' for f in files)}, but no `package-ecosystem: {ecos[0]}` "
                              f"update names it: add `{d}` to one's `directories:`, or say why not in "
                              f"`# noqa: dependabot {d} <reason>`"))
    return out


def main(argv):
    """Each finding as `path:line: message` (a GitHub `::error::` in Actions); exit 1 if any."""
    found, checked = [], 0
    for root in argv or ["."]:
        p = Path(root)
        if not p.exists():
            found.append(f"{root}: no such file or directory")
            continue
        bots = [p] if p.is_file() and p.name in DEPENDABOT else [] if p.is_file() else \
            [f for f in (p / ".github" / n for n in DEPENDABOT) if f.is_file()]
        wfs = [] if bots and p.is_file() else runnerlint.workflow_files(p)
        for f in wfs:
            found += [f"{f}:{line}: {msg}" for line, msg in problems(f.read_text(errors="replace"))]
        for f in bots:
            text, root = f.read_text(errors="replace"), f.resolve().parent.parent
            found += [f"{f}:{line}: {msg}" for line, msg in dependabot_problems(text)]
            if f.parent.name == ".github":
                found += [f"{f}:{line}: {msg}" for line, msg in dependabot_coverage(text, root)]
        checked += len(wfs) + len(bots)
    if not checked and not found:
        found.append(f"{', '.join(argv or ['.'])}: no workflow or dependabot.yml to check")
    for f in found:
        print(f"::error::{f}" if os.environ.get("GITHUB_ACTIONS") else f)
    if not found:
        print("workflow-lint: the fleet's workflow rules hold")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
