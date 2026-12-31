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
- **A merge doesn't cancel the master run a deploy waits for** (`master_cancel`, projects#2539). Read across a repo's
  workflows (`master_findings`): a workflow another one's `on: workflow_run: workflows:` names, when it runs on a push
  to master, has no `concurrency:` (its own or a job's) that cancels a master run in progress: `cancel-in-progress`
  false, or an expression false on every master run (`${{ github.event_name == 'pull_request' }}`, a `github.ref !=
  'refs/heads/master'`), or a group with `github.run_id`. Else each merge cancels the run before it, and a deploy that
  takes only a green run doesn't come while merges keep landing (angle-ai-protocol's testnet, 2026-12-22, 90 min).
- **A master push's change detection doesn't start from the push before** (`master_base`, projects#2539). In such a
  workflow, or one that deploys from a push to master itself (a job with `environment:`, or `deploy` a word of its id), no
  step a master push runs reads `github.event.before` (nor the workflow's or job's `env:`), or runs
  `dorny/paths-filter` / `tj-actions/changed-files` without `base:` / `base_sha:` (they default to it on a push): what
  a cancelled, replaced or red run before it left untested is outside that range, and nothing tests it. Diff against
  the last green master run's commit (angle-ai#7142), or run everything on a push. A job or step whose `if:` is false
  on a push (`github.event_name == 'pull_request'`) isn't read.
- **A setup step that later `always()`/`!cancelled()` steps depend on isn't skipped on an earlier failure** (`setup_if`,
  infra#1200). When a step sets up a toolchain (`actions/setup-*`, `*/setup-*`, `foundry-toolchain`, etc.), appends to
  `$GITHUB_PATH` or `/usr/local/bin`, or exports variables via `$GITHUB_ENV`, sits after an earlier non-checkout step
  that can fail, and lacks `always()`/`!cancelled()` itself, any failure before it skips the setup and makes later
  `always()`/`!cancelled()` steps fail with "tool missing" or empty variables — hiding the real failure (infra job
  162042035187: a gitleaks hit skipped `Install shellcheck` and surfaced as "shellcheck missing"). Give the setup step
  `always()`/`!cancelled()`, guard the later step on the setup succeeding (or `env.<VAR> != ''` / `hashFiles(…)`), or
  bake the tool into the runner image. A job too large to check within SETUP_IF_BUDGET is a finding too (fail closed,
  projects#3213).
- **Every `gitleaks` scan names its finding and redacts the secret** (`gitleaks_flags`, infra#1200). Each command
  a step runs that scans with gitleaks (`git|detect|dir|protect|stdin`, the binary from any path or as an image, with
  any persistent flags before the subcommand) passes `--verbose` (or `-v`) and full redaction (a bare `--redact` or
  `--redact=100`; the last of each flag wins, as in gitleaks), so a failed secret scan names the file and rule in CI
  logs without printing the secret value. Commands are read one at a time by a small shell tokenizer (quotes, backslashes,
  continuations, `$(…)`/`<(…)`/`>(…)`, `$'…'`, `#` comments, heredoc bodies and redirections handled; an unclosed quote is
  read as a literal), so a comment, heredoc or another command can't supply a flag; flags end at `--`, and a value
  flag's argument is never read as a flag.
- **A landing candidate's jobs ask for `ci-priority`** (`ci_priority`, projects#3465). agentd lands approved PRs
  through `agentd/train/<repo>-<id>` candidate PRs (lib/angleops/agentd/landing/queue.py, `PRIORITY_LABEL`), and each
  pool holds `priority_slots` for jobs asking for `ci-priority`. In a workflow on `pull_request`, a job the PR's run
  can start doesn't ask for the `ci` pool on such a head. Its `runs-on` is read as a candidate's run would take it:
  each `||` branch of a `${{ }}` in order, a branch whose `&&` condition fails there passed over (a negated
  `startsWith(github.head_ref, 'agentd/train/')`, `github.event_name == 'push'`), one that holds taken (the
  candidate test, also on `github.head_ref || github.ref_name` or `github.event.pull_request.head.ref`;
  `github.event_name != 'push'`), one it can't tell (a job output, a matrix value) passed over unless it's the last.
  A runtime value (angle-ai's `needs.changes.outputs.runner`, which its `changes` job routes) is trusted. Else the
  candidate queues first-in, first-out behind every PR's CI (the hub's `tests` waited 31 min, infra's `ci-ok` 39,
  2026-12-30). No list or branch asks for `ci` and `ci-priority` both. Not read: a job whose name is an advisory
  check's (ADVISORY: the merge doesn't wait for it), and a job that calls a reusable workflow (its `runs-on` is the
  callee's).

A `# noqa: <rule>[,<rule>] — <reason>` (the dash/colon is optional; whitespace also separates the rules from the reason)
on a job's key line, or in the comment lines right above it at the job's indentation or less, exempts that job from the
leading comma-separated RULES (or AUDIT_RULES, which `pj audit` checks) it names and no other: a rule name mentioned in the English reason never exempts that
rule. A `# noqa` with no known rule, an unknown rule, or no reason exempts nothing and is itself a finding
(D-20261219-1762-delegated, projects#1753).

Also `.github/dependabot.yml`: no `registries:` entry for packages.anglehq.net (`dependabot_problems`; the org-level
registry serves it to every repo's Dependabot, and an inline one fails GitHub's validation, filmkit#201), and **every
directory with a file Dependabot updates has an update** (`dependabot_coverage`, projects#1762): each directory holding
a MANIFESTS file (a lockfile, a Dockerfile, a compose file) is named by the `directory:` or `directories:` (globs as
Dependabot reads them) of an update of an ecosystem that reads it, so a new app's lockfile or image isn't left on the
versions it shipped with. Submodules, `node_modules`, `vendor`, `testdata` and `fixtures` aren't read; a directory left
out on purpose is named in `# noqa: dependabot /<dir> <reason>` (anywhere in the file), which covers those below it:
the `/…` words right after `dependabot` are its directories, not a path in the reason, and `/` is the root alone.

Where it runs: every repo's CI on a PR that touches its workflows or dependabot.yml (`pj forms` copies this file and
runnerlint.py to .github/scripts/workflow-lint/ beside templates/workflows/workflow-lint.yml, which in a private repo
also runs runnerlint.py itself, the hosted-runner check, projects#2911), agents/guard.py on an
agent's commit or push, `pj audit` (lib/angleops/repoaudit.py: CHECKS, and `dependabot`, `dependabot_coverage`) over
every hub repo after the merge, and tests/lint.py over the hub's own (or another repo's with --workflows). Standard library and
runnerlint's YAML reader only.

  python3 .github/scripts/workflow-lint/workflowlint.py [repo dir, workflow file or dependabot.yml …]

A path that doesn't exist, or a run that finds nothing to check, fails.
"""
import bisect, json, os, re, sys
from pathlib import Path

try:
    from angleops import runnerlint
except ImportError:     # the copy `pj forms` puts in a repo's .github/scripts/workflow-lint/, beside runnerlint.py
    import runnerlint

RULES = ("workflow_run", "outputs", "checkout", "permissions", "react_doctor", "pr_secrets", "master_cancel",
         "master_base", "setup_if", "gitleaks_flags", "ci_priority")
# Job rules `pj audit` alone checks (lib/angleops/repoaudit.py), read from the same `# noqa` so a job carries one form
# of exemption: this module never reports them, and a `# noqa` naming one is valid here (projects#3420).
AUDIT_RULES = ("hosted_macos",)
# the `pj audit` check (lib/angleops/repoaudit.py) each rule reports under
CHECKS = {"workflow_run": "workflow_rules", "outputs": "workflow_rules", "checkout": "workflow_rules",
          "permissions": "token_permissions", "react_doctor": "react_doctor", "pr_secrets": "pr_secrets",
          "master_cancel": "workflow_rules", "master_base": "workflow_rules", "setup_if": "workflow_rules",
          "gitleaks_flags": "secret_scan", "ci_priority": "workflow_rules", "noqa": "workflow_rules"}
# Rules the guard (lib/angleops/policy/pr.py) leaves out until angle-ai's Go port, which the live hook runs
# (`internal/policy/workflowlint.go`), has them, so the Python and Go evaluators decide the shared fixtures alike;
# CI's workflow-lint, `pj audit` and tests/lint.py apply every rule. The Go port has every rule but `ci_priority`
# (`setup_if` and `gitleaks_flags` since angle-ai#7317, projects#3059), which waits for its port (projects#3465).
GUARD_PENDING = ("ci_priority",)
NOQA = re.compile(r"#\s*noqa\b:?(.*)")
_NOQA_RULES = re.compile(r"^([A-Za-z_][\w-]*(?:\s*,\s*[A-Za-z_][\w-]*)*)(?:\s*(?:[:;—–-]+|\s)\s*|\s*$)(.*)")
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
# `ci_priority`: the check names agentd's merge never waits for (AGENTD_ADVISORY_CHECKS' default, read as agentd reads
# it: a job whose name holds one, any case), and what routes a landing candidate's job to the priority pool
ADVISORY = ("lighthouse", "loadtest", "screenshots", "capture", "trivy", "pnpm-audit", "govulncheck", "codeql",
            "analyze (", "tla+")
_CANDIDATE = re.compile(r"startsWith\(\s*(?:github\.head_ref(?:\s*\|\|\s*github\.ref_name)?|"
                        r"github\.event\.pull_request\.head\.ref)\s*,\s*'agentd/train/'\s*\)")
# the secrets a pull request's job may read: the token, and the R2 artifact store's keys (AngleOS/infra's upload- and
# download-artifact actions, projects#1674), which every repo's PR CI uses for its artifacts
PR_SECRETS = {"GITHUB_TOKEN", "ARTIFACTS_R2_ACCESS_KEY_ID", "ARTIFACTS_R2_SECRET_ACCESS_KEY", "ARTIFACTS_SIGNING_KEY"}
_SECRET = re.compile(r"\bsecrets\.([A-Za-z_]\w*)")
_SECRET_SET = re.compile(r"\bsecrets\.\w+\s*[!=]=\s*''|''\s*[!=]=\s*secrets\.\w+")
# `setup_if` (infra#1200): setup actions and shell patterns that establish tools or env vars for later steps
_SAFE_UNGATED_ACTION = re.compile(
    r"^(?:actions/(?:upload-artifact|cache/save)|AngleOS/infra/\.github/actions/upload-artifact"
    r"|\./\.github/actions/upload-artifact)(?:@|$)")
_SETUP_TOOLS = (
    (re.compile(r"^(?:actions/setup-node|\./.*setup-pnpm|[^/]+/setup-pnpm|[^/]+/setup-node)(?:@|$)"),
     ("node", "npm", "npx", "pnpm", "yarn", "corepack")),
    (re.compile(r"^actions/setup-go(?:@|$)"), ("go", "gofmt")),
    (re.compile(r"^actions/setup-python(?:@|$)"), ("python", "python3", "pip", "pip3", "pytest", "uv")),
    (re.compile(r"^actions/setup-java(?:@|$)"), ("java", "javac", "mvn", "gradle")),
    (re.compile(r"^actions/setup-dotnet(?:@|$)"), ("dotnet",)),
    (re.compile(r"^grafana/setup-k6-action(?:@|$)"), ("k6",)),
    (re.compile(r"^foundry-rs/foundry-toolchain(?:@|$)"), ("forge", "cast", "anvil", "chisel")),
    (re.compile(r"^docker/setup-buildx-action(?:@|$)"), ("buildx",)),
    (re.compile(r"^sigstore/cosign-installer(?:@|$)"), ("cosign",)),
    (re.compile(r"^(?:actions|[^/]+)/setup-[\w-]+(?:@|$)"), ()),
)
_ENV_REDIR = re.compile(r'''>>\s*["']?\$?\{?GITHUB_ENV\}?["']?''')
_PATH_WRITE = re.compile(r'''>>\s*["']?\$?\{?GITHUB_PATH\}?["']?''')
_SYS_INSTALL = re.compile(
    r"(?:(?:^|(?<=[\s;&|(]))install\s+(?:-[^\s;&|(]+\s+)*[^\s;&|(]+\s+/usr/local/bin\b"
    r"|\bapt-get\s+install\b|\bbrew\s+install\b|\bnpm\s+install\s+-g\b)")
_CLEANUP_RUN = re.compile(
    r"^\s*(?:rm\s+-rf|docker\s+image\s+(?:rm|ls\b)|docker\s+compose\s+down"
    r"|(?:\.\./|\./|\S*/)?(?:ci-buildkit\.sh|e2e\.sh)\s+down"
    r"|(?:\.\./|\./|\S*/)?memory-watch\.sh\s+report|kill\s+)")
_FILE_GUARD_EXIT0 = re.compile(r"^\s*\[\s+-[sfe][ \t]+[^\]\s][^\]]*\]\s*\|\|\s*exit\s+0\b")
_ONLY_OUTPUT = re.compile(r'''^(?:if\s+\[[^\]]+\];\s*then\s+)?echo[ \t]+[^>\s][^>\n]*>>\s*"?\$GITHUB_OUTPUT"?''')
_TRAILING_EXIT = re.compile(r"&&\s*exit\s+\d+\s*$")
_REPO_SCRIPT = re.compile(r"(?:^|[\s;&|(])(?:\.?/)?(?:bin|scripts|ci|deploy|ops|hosts)/[\w.-]+|\bmake\b")
_TOOL_NAME_STOP = frozenset({
    "install", "setup", "set", "up", "and", "the", "for", "with", "from", "pinned", "in", "on", "to", "of",
    "tests", "its", "their", "are", "made", "test", "ci", "holds", "none", "keys", "binary", "tool", "cli",
})
# `gitleaks_flags` (infra#1200): the subcommands that scan, and gitleaks v8's flags (persistent and per-subcommand)
# that take a value, so the word after one is neither the subcommand nor a flag. `--redact` takes none: a bare one is
# 100%, `--redact=<n>` redacts n%.
_GITLEAKS_SCANS = frozenset({"git", "detect", "dir", "directory", "files", "protect", "stdin"})
_GITLEAKS_VALUE_FLAGS = frozenset({
    "-c", "--config", "--exit-code", "-r", "--report-path", "-f", "--report-format", "-b", "--baseline-path", "-l",
    "--log-level", "--max-target-megabytes", "-i", "--gitleaks-ignore-path", "--enable-rule", "--max-decode-depth",
    "--report-template", "--diagnostics", "--diagnostics-dir", "--timeout", "--max-archive-depth",
    "-s", "--source", "--log-opts", "--platform"})
_GITLEAKS_TRUE = frozenset({"1", "t", "T", "true", "TRUE", "True"})
_DQUOTED = re.compile(r'"((?:[^"\\]|\\.)*)"', re.S)
_DQ_ESCAPE = re.compile(r'\\\r?\n|\\([$`"\\])')
_SQUOTED = re.compile(r"'([^']*)'")
_DQ_RUN = re.compile(r'[^\\"`$]+')
_WORD_RUN = re.compile(r"[^ \t\r\n\\'\"`$<>();&|]+")
_ANSI_C = re.compile(r"\$'((?:[^'\\]|\\.)*)'", re.S)
_ANSI_ESCAPE = re.compile(r"\\(.)", re.S)
_REDIR_OP = re.compile(r"&>>?|<<<|<<-?|<>|>>|>\||[<>]&?")
_ENV_CHECKED = re.compile(r"\benv\.([A-Za-z_]\w*)\s*!=\s*''")
_ENV_DEFAULT_HEAD = re.compile(r"\$\{[A-Za-z_]\w*:?-")     # `${VAR:-` / `${VAR-`: VAR has a default (its text is kept)
_ENV_READ = re.compile(r"\$\{([A-Za-z_]\w*)\}|\$([A-Za-z_]\w*)|\benv\.([A-Za-z_]\w*)\b")
_TOOL_WORD = re.compile(r"[\w-]+")
# `setup_if`'s work cap per job, in (setup, later `always()` step) pairs, (setup, later step, tool name) checks and
# `steps.<id>` reach edges; the Go port's
# `wfSetupIfBudget` (angle-ai#7328). Real jobs spend well under a thousand.
SETUP_IF_BUDGET = 1 << 22
_STEP_REF = re.compile(r"\bsteps\.([A-Za-z_][\w-]*)\.(?:outcome|conclusion|outputs)\b")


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


def _parse_noqa(text, job_id):
    """Parse `# noqa: <rule>[,<rule>] — <reason>` on the job's key line, or in comment lines right above it at the job's
    indentation or less. Returns (exempt_rules, [(line, message)]): invalid `# noqa` lines exempt nothing and fail."""
    raw = text.splitlines()
    n = runnerlint._line_of(text, job_id)
    job_ind = len(raw[n - 1]) - len(raw[n - 1].lstrip())
    top = n - 1
    while (top > 0 and raw[top - 1].lstrip().startswith("#")
           and len(raw[top - 1]) - len(raw[top - 1].lstrip()) <= job_ind):
        top -= 1
    known = RULES + AUDIT_RULES
    exempt, errors, valid = set(), [], ", ".join(known)
    for idx in range(top, n):
        line = raw[idx]
        if idx == n - 1:
            line = line[len(runnerlint._strip_comment(line)):]
        m = NOQA.search(line)
        if not m:
            continue
        lno, tail = idx + 1, m.group(1).strip()
        parsed = _NOQA_RULES.match(tail)
        if not parsed:
            errors.append((lno, f"job `{job_id}` has a `# noqa` with no known rule: name the rule(s) first, "
                                f"`# noqa: <rule>[,<rule>] — <reason>` (rules: {valid})"))
            continue
        names = [r.strip() for r in parsed.group(1).split(",")]
        bad = [r for r in names if r not in known]
        if bad:
            if not any(r in known for r in names):
                errors.append((lno, f"job `{job_id}` has a `# noqa` with no known rule "
                                    f"(got {', '.join(f'`{r}`' for r in bad)}): name the rule(s) first, "
                                    f"`# noqa: <rule>[,<rule>] — <reason>` (rules: {valid})"))
            else:
                errors.append((lno, f"job `{job_id}` has a `# noqa` with unknown rule "
                                    f"{', '.join(f'`{r}`' for r in bad)}: name only known rule(s) first, "
                                    f"`# noqa: <rule>[,<rule>] — <reason>` (rules: {valid})"))
            continue
        if not _reason(parsed.group(2), known):
            errors.append((lno, f"job `{job_id}` has `# noqa: {', '.join(names)}` with no reason: "
                                f"say why (`# noqa: <rule>[,<rule>] — <reason>`)"))
            continue
        exempt.update(names)
    return exempt, errors


def _reason(said, named=()):
    """Whether a `# noqa:` says why, past the rules (and the directories) it names: one that doesn't exempts nothing."""
    rest = re.sub(r"(?<![\w.])(?:" + "|".join(map(re.escape, set(named) | {"dependabot"})) + r")(?![\w.])", " ", said)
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
    """`expr` without its `${{ }}` and the parentheses around all of it, in one pass over it (a PR's workflow is
    untrusted: peeling a pair at a time and re-reading the rest took 8 s on 5,000 pairs, projects#3576)."""
    e = expr.strip()
    m = re.fullmatch(r"\$\{\{(.*)\}\}", e, re.S)
    e = m.group(1).strip() if m else e
    if e.count("'") % 2:       # an unclosed string quotes every `)` after it, so no pair but the outer one can match
        return e[1:-1].strip() if e.startswith("(") and e.endswith(")") and _balanced(e[1:-1]) else e
    match, opened, quoted = {}, [], False
    for i, c in enumerate(e):
        if c == "'":
            quoted = not quoted
        elif not quoted and c == "(":
            opened.append(i)
        elif not quoted and c == ")" and opened:
            match[opened.pop()] = i
    lo, hi = 0, len(e) - 1
    while lo < hi and e[lo] == "(" and match.get(lo) == hi:
        lo, hi = lo + 1, hi - 1
        while lo <= hi and e[lo].isspace():
            lo += 1
        while hi >= lo and e[hi].isspace():
            hi -= 1
    return e[lo:hi + 1]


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


class _TooDeep(ValueError):
    """An expression (an `if:`, a `${{ }}`, a `runs-on`) nested deeper than runnerlint.MAX_DEPTH: the rules that read
    it fail closed (a PR's workflow is untrusted, and Python's recursion limit would raise out of findings())."""


def _depth(depth):
    if depth > runnerlint.MAX_DEPTH:
        raise _TooDeep()
    return depth + 1


def _branches(cond, depth=0):
    """The `||` branches of `cond`, nested ones flattened: [[`&&` term, …], …]. _TooDeep past MAX_DEPTH."""
    depth = _depth(depth)
    e = _unwrap(cond)
    parts = _split(e, "||")
    if len(parts) > 1:
        return [b for p in parts for b in _branches(p, depth)]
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


def _term_off_prs(term, prs, depth=0):
    """Whether one `&&` term is false on every pull request event in `prs`."""
    t = _unwrap(term)
    if len(_split(t, "||")) > 1:
        return _off_prs(t, prs, depth)
    if m := re.fullmatch(r"github\.event_name\s*(==|!=)\s*'([\w-]+)'", t):
        return m.group(2) not in prs if m.group(1) == "==" else set(prs) == {m.group(2)}
    if re.fullmatch(r"startsWith\(\s*github\.ref\s*,\s*'refs/tags/[^']*'\s*\)|github\.ref\s*==\s*'refs/tags/[^']*'|"
                    r"github\.ref_type\s*==\s*'tag'", t):
        return True
    if re.fullmatch(r"github\.ref\s*==\s*'refs/heads/[^']*'|startsWith\(\s*github\.ref\s*,\s*'refs/heads/[^']*'\s*\)", t):
        return set(prs) == {"pull_request"}      # a pull_request_target run has the base branch's ref
    return False


def _off_prs(cond, prs, depth=0):
    """Whether `cond` (an `if:` or an expression) is false on a pull request: each of its `||` branches has an `&&` term
    that is (`github.event_name` another event, a tag's or a branch's `github.ref`)."""
    depth = _depth(depth)
    return all(any(_term_off_prs(t, prs, depth) for t in terms) for terms in _branches(cond, depth))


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
            job = jobs.get(jid, {})
            cond = job.get("if") if isinstance(job.get("if"), str) else ""
            memo[jid] = not (cond and _off_prs(cond, prs)) and (
                bool(cond and _UNGATED.search(cond))
                or all(reached(n, seen + (jid,)) for n in runnerlint.needs(job) if n not in seen))
        return memo[jid]
    return {jid for jid in jobs if reached(jid)}


def _on_candidate(term, depth=0):
    """Whether one condition holds on an agentd landing candidate's pull request run: True, False, or None (unknown).
    `!` binds tighter than `&&` and `||`, as in GitHub's expressions."""
    depth = _depth(depth)
    t = _unwrap(term)
    if len(alts := _split(t, "||")) > 1:
        vs = [_on_candidate(a, depth) for a in alts]
        return True if True in vs else False if all(v is False for v in vs) else None
    if len(terms := _split(t, "&&")) > 1:
        return _all_true(terms, depth)
    m = re.match(r"(?:!\s*(?!=))+", t)
    if m and m.end() < len(t):
        v = _on_candidate(t[m.end():], depth)
        return v if v is None or m.group(0).count("!") % 2 == 0 else not v
    if _CANDIDATE.fullmatch(t):
        return True
    if m := re.fullmatch(r"github\.event_name\s*(==|!=)\s*'([\w-]+)'", t):
        return (m.group(2) == "pull_request") == (m.group(1) == "==")
    return False if _term_off_prs(t, ("pull_request",), depth) else None


def _all_true(terms, depth=0):
    vs = [_on_candidate(x, depth) for x in terms]
    return False if False in vs else True if all(vs) else None


def _runner_options(expr):
    """A `runs-on` expression's results, in order: [(whether its condition holds on a candidate, its labels or None
    for a runtime value: a job output, a matrix or input)]. `fromJSON('<list>')` and, inside a `fromJSON(…)`, a
    quoted list are labels; a quoted string elsewhere is one label, as GitHub reads it. _TooDeep past MAX_DEPTH."""
    e, in_json, depth = _unwrap(expr), False, 0
    while (m := re.fullmatch(r"fromJSON\((.*)\)", e, re.S)) and _balanced(m.group(1)) and not \
            re.fullmatch(r"\s*'.*'\s*", m.group(1), re.S):
        e, in_json, depth = _unwrap(m.group(1)), True, _depth(depth)
    out = []
    for branch in _split(e, "||"):
        *conds, value = _split(branch, "&&")
        v = _unwrap(value)
        lit = re.fullmatch(r"(?:fromJSON\(\s*'(.*)'\s*\)|'(.*)')", v, re.S)
        labels = None
        if lit:
            raw = (lit.group(1) if lit.group(1) is not None else lit.group(2)).replace("''", "'")
            labels = [raw]
            if lit.group(1) is not None or in_json:
                if raw.count("[") + raw.count("{") > runnerlint.MAX_DEPTH:
                    raise _TooDeep()
                try:
                    got = json.loads(raw)
                    labels = [str(x) for x in (got if isinstance(got, list) else [got])]
                except ValueError:
                    pass
        out.append((_all_true(conds, depth) if conds else True, labels))
    return out


def _priority_problem(jid, job, label):
    """A job a pull request runs that asks for the `ci` pool on agentd's landing candidates (or for `ci` and
    `ci-priority` both), or None. Each `${{ }}` of its `runs-on` is read branch by branch for a candidate's run: a
    branch whose condition fails there is passed over, one that holds is taken, and one that can't be told (a job
    output, a matrix value) is passed over unless it is the last; a runtime value (`needs.changes.outputs.runner`,
    angle-ai's route) is trusted. An expression nested deeper than runnerlint.MAX_DEPTH is a finding (fail closed)."""
    name = str(job.get("name") or jid).lower()
    if "uses" in job or any(a in name for a in ADVISORY):
        return None
    runs_on = job.get("runs-on")
    if isinstance(runs_on, dict):
        runs_on = runs_on.get("labels")
    items = [str(x).strip() for x in runnerlint._list(runs_on)]
    static = {x for x in items if "${{" not in x}
    try:
        options = [_runner_options(x) for x in dict.fromkeys(x for x in items if re.fullmatch(r"\$\{\{.*\}\}", x, re.S))]
    except (_TooDeep, RecursionError):
        return (f"{label}'s `runs-on` nests deeper than {runnerlint.MAX_DEPTH} levels, so where it sends agentd's "
                f"landing candidates can't be read: flatten it (projects#3465)")
    both = {"ci", "ci-priority"}
    if both <= static or any(both <= static | set(lb) for opts in options for _, lb in opts if lb):
        return f"{label} asks for both `ci` and `ci-priority`: a runner of each pool carries only one"
    got = set(static)
    for opts in options:
        pick = next((lb for i, (ok, lb) in enumerate(opts) if ok or (ok is None and i == len(opts) - 1)), None)
        got |= set(pick or ())
    if "ci" not in got:
        return None
    return (f"{label} asks for the `ci` pool on agentd's landing candidates too, so they queue behind every PR's CI: "
            f"send `agentd/train/*` heads to `ci-priority`, e.g. `runs-on: ${{{{ (github.event_name != "
            f"'pull_request' || startsWith(github.head_ref, 'agentd/train/')) && fromJSON('[\"self-hosted\","
            f"\"ci-priority\",\"Linux\"]') || fromJSON('[\"self-hosted\",\"ci\",\"Linux\"]') }}}}`, or route it "
            f"through a job output as angle-ai's `changes` does (projects#3465)")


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


MASTER = ("master", "main")
# the change-detection actions that, on a push, diff against `github.event.before` unless handed a base → that input
_DIFF_ACTIONS = {"dorny/paths-filter": "base", "tj-actions/changed-files": "base_sha"}
_BEFORE = re.compile(r"\bgithub\.event\.before\b")
_RUN_ID = re.compile(r"\bgithub\.run_id\b")
_DEPLOY_JOB = re.compile(r"(?i)(?:^|[-_])deploy(?:[-_]|$)")     # `deploy`, `deploy-staging`; not `deployments`
_MASTER_REF = "|".join(MASTER)


def _term_off_master(term, events, depth=0):
    """Whether one `&&` term is false on every master run of `events` (None: of any event a pull request doesn't
    start): `github.event_name` another event, or a `github.ref` / `github.ref_name` that isn't master's."""
    t = _unwrap(term)
    if len(_split(t, "||")) > 1:
        return _off_master(t, events, depth)
    if m := re.fullmatch(r"github\.event_name\s*(==|!=)\s*'([\w-]+)'", t):
        on = m.group(2) not in PR_EVENTS + ("merge_group",) if events is None else m.group(2) in events
        return not on if m.group(1) == "==" else events is not None and set(events) == {m.group(2)}
    if re.fullmatch(rf"github\.ref\s*!=\s*'refs/heads/(?:{_MASTER_REF})'|github\.ref_name\s*!=\s*'(?:{_MASTER_REF})'|"
                    r"github\.ref\s*!=\s*format\(\s*'refs/heads/\{0\}'\s*,\s*github\.event\.repository\."
                    r"default_branch\s*\)|github\.ref_name\s*!=\s*github\.event\.repository\.default_branch", t):
        return True
    if m := re.fullmatch(r"github\.ref\s*==\s*'refs/(heads|tags)/([^']*)'|github\.ref_name\s*==\s*'()([^']*)'", t):
        return m.group(1) == "tags" or (m.group(2) or m.group(4)) not in MASTER
    return bool(re.fullmatch(r"startsWith\(\s*github\.ref\s*,\s*'refs/tags/[^']*'\s*\)|github\.ref_type\s*==\s*'tag'",
                             t))


def _off_master(cond, events, depth=0):
    """Whether `cond` is false on every master run of `events`: each `||` branch has a term that is."""
    depth = _depth(depth)
    return all(any(_term_off_master(t, events, depth) for t in terms) for terms in _branches(cond, depth))


def _on_master_push(on):
    """Whether a workflow's `on:` (triggers()) takes a push to master."""
    if "push" not in on:
        return False
    f = on["push"] or {}
    if "branches" in f:
        return any(b in MASTER or _GLOB.search(str(b)) for b in runnerlint._list(f["branches"]))
    if "branches-ignore" in f:
        return not any(b in MASTER for b in runnerlint._list(f["branches-ignore"]))
    return "tags" not in f


def _cancels_master(conc):
    """Why a `concurrency:` cancels a master run in progress, or None: `cancel-in-progress` true, or an expression not
    false on every master run (`${{ github.event_name == 'pull_request' }}` is). A group with `github.run_id` in it
    never holds another run, so it cancels nothing."""
    if not isinstance(conc, dict):
        return None             # `concurrency: <group>` alone queues, it never cancels
    cancel, group = conc.get("cancel-in-progress"), str(conc.get("group") or "")
    if not isinstance(cancel, str) or cancel.strip() in ("", "false") or _RUN_ID.search(group):
        return None
    if cancel.strip() == "true":
        return "`cancel-in-progress: true`"
    try:
        off = _off_master(cancel, None)
    except _TooDeep:        # fail closed: an expression that can't be read may be true on a master run
        return f"a `cancel-in-progress:` nested deeper than {runnerlint.MAX_DEPTH} levels (it can't be read)"
    return None if off else f"`cancel-in-progress: {cancel.strip()}` (true on a master run)"


def _concurrency_line(text):
    """The line of the workflow's top-level `concurrency:` (its `cancel-in-progress:` when that's on its own line)."""
    raw = text.splitlines()
    top = next((i for i, x in enumerate(raw) if re.match(r"concurrency\s*:", x)), None)
    if top is None:
        return 1
    for i in range(top + 1, len(raw)):
        if raw[i].strip() and not raw[i][0].isspace() and not raw[i].lstrip().startswith("#"):
            break
        if re.match(r"\s+cancel-in-progress\s*:", raw[i]):
            return i + 1
    return top + 1


def _diffs_from_before(step):
    """Why a step diffs a master push against the push before it, or None: it reads `github.event.before`, or runs a
    change-detection action (_DIFF_ACTIONS) without the input that sets its base."""
    if any(_BEFORE.search(s) for s in _strings(step)):
        return "reads `github.event.before`"
    uses = step.get("uses") if isinstance(step.get("uses"), str) else ""
    action = uses.split("@")[0]
    if action in _DIFF_ACTIONS:
        given = step.get("with") if isinstance(step.get("with"), dict) else {}
        if not str(given.get(_DIFF_ACTIONS[action]) or "").strip():
            return f"runs `{action}` without `{_DIFF_ACTIONS[action]}:` (on a push it diffs against the push before)"
    return None


def master_findings(texts):
    """→ [(name, line, rule, message)] across one repo's workflows (`texts`: {file name: text}), for the master runs a
    deploy depends on: each workflow another's `on: workflow_run: workflows:` names (by its `name:`, else its path),
    and each that deploys from a push to master itself (a job with `environment:`, or `deploy` a word of its id).

    - `master_cancel` (a workflow a `workflow_run` waits for, when it runs on a push to master): its concurrency, the
      workflow's or a job's, doesn't cancel a master run in progress. A merge would cancel the run the deploy waits
      for, and a deploy that runs only on a green run never comes (angle-ai-protocol's testnet, 2026-12-22: 90 min
      without a deploy). Limit it to pull requests: `${{ github.event_name == 'pull_request' }}`.
    - `master_base` (both kinds): no step a master push runs diffs against `github.event.before`, nor runs
      dorny/paths-filter or tj-actions/changed-files without its base: when the run before was cancelled, replaced or
      red, what it left untested is outside that range and is never tested. Compare with the last green master run's
      commit, or run everything on a push.

    A job's `# noqa: master_cancel|master_base — <reason>` exempts it, as for the other rules; the workflow's own
    `concurrency:` is waived in repos.toml (`workflow_rules`)."""
    docs = {}
    for name, text in texts.items():
        try:
            docs[name] = runnerlint.load(inline_block_scalars(text))
        except (ValueError, IndexError):
            continue            # findings() already reports it
    waited = set()
    for doc in docs.values():
        run = runnerlint.triggers(doc).get("workflow_run") or {}
        waited |= {str(w) for w in runnerlint._list(run.get("workflows"))}
    out = []
    for name, doc in sorted(docs.items()):
        on, jobs, text = runnerlint.triggers(doc), runnerlint.jobs(doc), texts[name]
        if not _on_master_push(on):
            continue
        title = str(doc.get("name") or f".github/workflows/{name}")
        is_waited = title in waited or f".github/workflows/{name}" in waited
        deploys = any(isinstance(j, dict) and ("environment" in j or _DEPLOY_JOB.search(jid)) for jid, j in jobs.items())
        if not (is_waited or deploys):
            continue
        who = f"`{title}` (a `workflow_run` deploy waits for it)" if is_waited else f"`{title}` (it deploys)"
        if is_waited and (why := _cancels_master(doc.get("concurrency"))):
            out.append((name, _concurrency_line(text), "master_cancel",
                        f"{who} has {why}: a merge cancels the master run the deploy waits for, so it never deploys "
                        f"(angle-ai-protocol, 2026-12-22): limit it to pull requests, `cancel-in-progress: "
                        f"${{{{ github.event_name == 'pull_request' }}}}`"))
        for jid, job in jobs.items():
            if not job:
                continue
            exempt, _ = _parse_noqa(text, jid)       # findings() reports an invalid `# noqa`
            line, cond = runnerlint._line_of(text, jid), job.get("if") if isinstance(job.get("if"), str) else ""
            if "master_cancel" not in exempt and is_waited and (why := _cancels_master(job.get("concurrency"))):
                out.append((name, line, "master_cancel",
                            f"job `{jid}` of {who} has {why}: a merge cancels the master run the deploy waits for: "
                            f"limit it to pull requests"))
            if "master_base" in exempt:
                continue
            try:
                if cond and _off_master(cond, ("push",)):
                    continue
                env = [doc.get("env"), job.get("env")]
                why = "reads `github.event.before`" if any(_BEFORE.search(s) for s in _strings(env)) else next(
                    (w for st in _steps(job) if not (isinstance(st.get("if"), str) and _off_master(st["if"], ("push",)))
                     for w in [_diffs_from_before(st)] if w), None)
            except _TooDeep:
                out.append((name, line, "master_base", _too_deep(f"job `{jid}` of {who}", "an `if:`")))
                continue
            if why:
                out.append((name, line, "master_base",
                            f"job `{jid}` of {who} {why} on a master push: what a cancelled, replaced or red run "
                            f"before it left untested is outside that range and is never tested. Diff against the "
                            f"last green master run's commit, or run everything on a push"))
    return out


def _env_writes(run):
    """Variable names written via `echo|printf NAME=... >> "$GITHUB_ENV"` in `run` (linear-time scan)."""
    found, pos = set(), 0
    for m in _ENV_REDIR.finditer(run):
        seg = run[pos:m.start()]
        pos = m.end()
        last = max(seg.rfind("echo "), seg.rfind("printf "))
        if last >= 0:
            if a := re.match(r'''(?:echo|printf)\s+(?:-[a-zA-Z]+\s+)*["']?([A-Za-z_][A-Za-z0-9_]*)=''', seg[last:]):
                found.add(a.group(1))
    return tuple(sorted(found))


def _step_label(step, idx):
    return str(step.get("name") or str(step.get("uses") or "").split("@")[0] or f"step {idx + 1}")


def _setup_kinds(step):
    """[(kind, items)] describing what tools or env vars `step` sets up for later steps."""
    out = []
    uses, run = str(step.get("uses") or ""), str(step.get("run") or "")
    for pat, tools in _SETUP_TOOLS:
        if pat.match(uses):
            out.append(("action", tools))
            break
    if _PATH_WRITE.search(run) or _SYS_INSTALL.search(run):
        words = [w.lower() for w in re.findall(r"[A-Za-z][A-Za-z0-9_-]{1,}", str(step.get("name") or ""))
                 if w.lower() not in _TOOL_NAME_STOP]
        out.append(("path", tuple(words)))
    evars = _env_writes(run)
    if evars:
        out.append(("env", evars))
    return out


def _unguarded_reads(step):
    """→ the env var names `step` reads without a default (`${VAR:-...}` / `${VAR-...}`) or an `if:` check
    `env.VAR != ''`. One pass with static regexes per step, so `setup_if` intersects sets instead of compiling three
    regexes per (setup, later step, variable) (round-4 security review)."""
    checked = set(_ENV_CHECKED.findall(str(step.get("if") or "")))
    joined = "\n".join(s for k, v in step.items() if k != "if" for s in _strings(v))
    reads = {a or b or c for a, b, c in _ENV_READ.findall(_ENV_DEFAULT_HEAD.sub("", joined))}
    return reads - checked


def _post_setup_reach(steps, budget):
    """→ for each step k, the latest setup index its `if:` proves ran (`len(steps)` for `hashFiles(...)`, -1 for
    none): a `steps.<id>` reference to step j proves every setup at or before j when j only runs on `success()`, or
    else whatever j's own `if:` proves, capped at j. One iterative pass per job (each step resolved once, no
    recursion), so `setup_if` is a lookup per (setup, later step) pair; a reference cycle proves nothing. Each
    reference edge spends one unit of `budget`."""
    n = len(steps)
    ids = {}
    for j, st in enumerate(steps):
        ids.setdefault(str(st.get("id") or ""), []).append(j)
    conds = [str(st.get("if") or "") for st in steps]
    targets = []
    for c in conds:
        refs = [] if "hashFiles(" in c else [ids.get(sid, ()) for sid in dict.fromkeys(_STEP_REF.findall(c))]
        budget.spend(sum(len(r) for r in refs))
        targets.append([j for r in refs for j in r])
    ungated = [bool(_UNGATED.search(c)) for c in conds]
    reach = {}
    for root in range(n):
        if root in reach:
            continue
        stack, open_ = [(root, iter(targets[root]))], {root}
        while stack:
            k, it = stack[-1]
            nxt = next((j for j in it if ungated[j] and j not in reach and j not in open_), None)
            if nxt is not None:
                stack.append((nxt, iter(targets[nxt])))
                open_.add(nxt)
                continue
            stack.pop()
            open_.discard(k)
            reach[k] = n if "hashFiles(" in conds[k] else max(
                (min(j, reach.get(j, -1)) if ungated[j] else j for j in targets[k]), default=-1)
    return [reach[k] for k in range(n)]


def _step_dependence(step):
    """→ how a later step can depend on a setup step, whatever the setup: (`env`: the env var names it reads
    unguarded, `run`: True (any tool), False (none), or its `_tool_words` to look the setup's tool names up in).
    Computed once per step, so `setup_if` costs set lookups per (setup, later step) pair."""
    uses = str(step.get("uses") or "")
    run = str(step.get("run") or "").strip()
    reads = _unguarded_reads(step)
    if uses and _SAFE_UNGATED_ACTION.match(uses):
        return reads, False
    if not run:
        return set(), False
    if _CLEANUP_RUN.match(run) or _FILE_GUARD_EXIT0.match(run):
        return set(), False
    bare = _TRAILING_EXIT.sub("", run)
    if _ONLY_OUTPUT.match(run) or (bare.startswith(("echo ", "echo\t")) and not re.search(r"[;&|]", bare)):
        return reads, False
    if _REPO_SCRIPT.search(run):
        return reads, True
    return reads, _tool_words(run)


def _tool_words(run):
    """→ the words of `run` a tool name can be: each maximal run of `[\\w-]` not straight after a `.` or `/`
    (`npm` in `npm ci` and `$(npm bin)`; not a path's last part, an extension, or part of `npm-run`). Read once per step, so `setup_if`
    checks a setup's tools with set lookups instead of one regex search of the script per (setup, later step) pair
    (projects#3213; angle-ai#7328's `wfToolWords` in the Go port)."""
    return frozenset(m.group() for m in _TOOL_WORD.finditer(run) if run[m.start() - 1:m.start()] not in (".", "/"))


def _step_depends_on_setup(dep, kind, items):
    """Whether a later step with `_step_dependence` `dep` uses what a setup of `kind` provides: an env var in `items`,
    or a tool in `items` (any tool when it names none) among its `run:`'s `_tool_words`."""
    reads, run = dep
    if kind == "env":
        return not reads.isdisjoint(items)
    if isinstance(run, bool):
        return run
    return not items or not run.isdisjoint(items)


class _Budget:
    """`setup_if`'s work cap for one job: (setup, later step) checks and `steps.<id>` reach edges each spend a unit,
    and past SETUP_IF_BUDGET it raises _OverBudget, which the rule reports as a finding (fail closed) rather than
    leaving a PR-controlled workflow to stall the checker or agentd (projects#3213; angle-ai#7328's
    `wfSetupIfBudget`)."""

    def __init__(self):
        self.left = SETUP_IF_BUDGET

    def spend(self, n=1):
        self.left -= n
        if self.left < 0:
            raise _OverBudget


class _OverBudget(Exception):
    pass


def _setup_if_problem(job, label):
    """A setup step after a failable non-checkout step that lacks `always()`/`!cancelled()` while a later
    `always()`/`!cancelled()` step depends on it (infra#1200). A job too large to check within SETUP_IF_BUDGET is a
    finding too."""
    try:
        return _setup_if_scan(_steps(job), label, _Budget())
    except _OverBudget:
        return (f"{label} has more setup steps, later `always()`/`!cancelled()` steps and `steps.<id>` references than "
                f"`setup_if` checks ({SETUP_IF_BUDGET} pairs and edges): split the job so the check can read it")


def _setup_if_scan(steps, label, budget):
    ungated = [k for k, st in enumerate(steps) if _UNGATED.search(str(st.get("if") or ""))]
    if not ungated:
        return None
    reach, deps = None, {}
    earlier_can_fail = False
    for i, s in enumerate(steps):
        if i:
            prev = steps[i - 1]
            earlier_can_fail = earlier_can_fail or (
                not _CHECKOUT.match(str(prev.get("uses") or ""))
                and str(prev.get("continue-on-error") or "").strip().lower() != "true")
        if not earlier_can_fail:
            continue
        kinds = _setup_kinds(s)
        if not kinds or _UNGATED.search(str(s.get("if") or "")):
            continue
        reach = _post_setup_reach(steps, budget) if reach is None else reach
        kinds = [(kind, frozenset(items)) for kind, items in kinds]
        for k in ungated[bisect.bisect_right(ungated, i):]:
            budget.spend()
            if reach[k] >= i:
                continue
            sk = steps[k]
            if k not in deps:
                deps[k] = _step_dependence(sk)
            for kind, items in kinds:
                budget.spend(max(1, len(items)))
                if _step_depends_on_setup(deps[k], kind, items):
                    setup_lbl, dep_lbl = _step_label(s, i), _step_label(sk, k)
                    return (f"{label} runs `{dep_lbl}` under `always()`/`!cancelled()`, but earlier setup step "
                            f"`{setup_lbl}` has no `always()`/`!cancelled()` and will be skipped if a preceding step "
                            f"fails: give `{setup_lbl}` the same condition (or guard `{dep_lbl}` on `{setup_lbl}` "
                            f"succeeding, or bake the tool into the runner image)")
    return None


class _Frame:
    """One context of `_shell_commands`' scan: the script (kind ``), a `$(…)`/`<(…)`/`>(…)` (`(`, with its depth of
    plain parens), a backtick, each with its own command's words, or a `"…"` (`"`), whose text goes to the word being
    built in the frame below it."""
    __slots__ = ("kind", "pos", "words", "buf", "depth", "heredocs", "redir")

    def __init__(self, kind, pos):
        self.kind, self.pos, self.words, self.buf, self.depth, self.heredocs, self.redir = kind, pos, [], None, 0, [], None


def _shell_commands(run):
    """Each simple command of a `run:` script as its list of words (quotes removed), including the commands inside
    `$(…)`, `<(…)`, `>(…)` and backticks, at any depth and inside `"…"`. A small tokenizer rather than shlex: one pass
    with a stack of frames, so nesting costs nothing extra. `\\<newline>` joins anywhere outside single quotes; `'…'`,
    `$'…'` (with `\\'`) and `"…"` are one word; a substitution stays in its enclosing word as `\0`; an unquoted `#` at
    a word's start comments out the rest of its line (inside `$(…)` too); heredoc bodies are skipped; commands split on
    newlines and `;`, `&`, `|`, `(`, `)`; a redirection (`>f`, `2>&1`, `&>f`, `<f`, `<<<w`) drops its target but stays
    in its command. When a quote or substitution never closes (a syntax error to bash), the script is read once more
    with quotes from that opener on paired by plain rules (no nesting; one that doesn't pair is a literal), so one
    stray quote can't hide the rest of the script and the scan stays linear: two passes at most."""
    cmds, unclosed = _shell_pass(run, len(run) + 1)
    return cmds if unclosed is None else _shell_pass(run, unclosed)[0]


def _shell_pass(run, plain):
    """→ (commands, position of the first opener that never closes, or None). From position `plain` on, quotes pair
    by plain rules without nesting and a quote that doesn't pair is a literal (`_shell_commands`' second pass)."""
    n, cmds, stack, i = len(run), [], [_Frame("", 0)], 0

    def end_word(f):
        if f.buf is not None:
            w, f.buf = "".join(f.buf), None
            if f.redir is None:
                f.words.append(w)
            elif f.redir in ("<<", "<<-"):
                f.heredocs.append((w, f.redir == "<<-"))
            f.redir = None

    def end_cmd(f):
        end_word(f)
        if f.words:
            cmds.append(f.words)
        f.words, f.redir = [], None

    def text(f, t):
        if f.buf is None:
            f.buf = []
        f.buf.append(t)

    def failed(at):
        return cmds, (stack[1].pos if len(stack) > 1 else at)

    while i < n:
        f, c = stack[-1], run[i]
        if f.kind == '"':                       # inside "…": only \, ", ` and $( are special
            w = stack[-2]
            if c == '"':
                stack.pop()
                i += 1
            elif c == "\\":
                nx = run[i + 1:i + 2]
                if nx == "\n" or run.startswith("\r\n", i + 1):
                    i += 2 if nx == "\n" else 3
                else:
                    text(w, nx if nx and nx in '$`"\\' else c + nx)
                    i += 2
            elif c == "`" or run.startswith("$(", i):
                text(w, "\0")
                stack.append(_Frame("`" if c == "`" else "(", i))
                i += 1 if c == "`" else 2
            else:
                m = _DQ_RUN.match(run, i)
                text(w, m.group() if m else c)
                i = m.end() if m else i + 1
        elif c == "\\":
            nx = run[i + 1:i + 2]
            if nx == "\n" or run.startswith("\r\n", i + 1):
                i += 2 if nx == "\n" else 3
            else:
                text(f, nx)
                i += 2
        elif c == "#" and f.buf is None:        # a comment: its quotes and `)` don't count
            e = run.find("\n", i)
            i = n if e < 0 else e
        elif c in " \t\r":
            end_word(f)
            i += 1
        elif c == "\n":
            end_cmd(f)
            i += 1
            for delim, strip in f.heredocs:     # skip each pending heredoc's body, up to its delimiter line
                while i < n:
                    e = run.find("\n", i)
                    e = n if e < 0 else e
                    line = run[i:e].rstrip("\r")
                    i = e + 1
                    if (line.lstrip("\t") if strip else line) == delim:
                        break
            f.heredocs = []
        elif c == "'" or (c == "$" and run.startswith("'", i + 1)):
            m = (_SQUOTED if c == "'" else _ANSI_C).match(run, i)
            if m:
                text(f, m.group(1) if c == "'" else _ANSI_ESCAPE.sub(r"\1", m.group(1)))
                i = m.end()
            elif i < plain:
                return failed(i)
            else:
                text(f, c)
                i += 1
        elif c == '"' and i >= plain:
            m = _DQUOTED.match(run, i)
            text(f, _dq_body(m.group(1)) if m else c)
            i = m.end() if m else i + 1
        elif c == '"':
            text(f, "")
            stack.append(_Frame('"', i))
            i += 1
        elif c == "`" and f.kind == "`":
            end_cmd(f)
            stack.pop()
            i += 1
        elif i < plain and (c == "`" or (c in "$<>" and run.startswith("(", i + 1))):
            text(f, "\0")                       # `$(cmd)`, `<(cmd)`, `>(cmd)`, `` `cmd` ``: its commands are read too
            stack.append(_Frame("`" if c == "`" else "(", i))
            i += 1 if c == "`" else 2
        elif c in "<>" or (c == "&" and run.startswith(">", i + 1)):
            if f.buf is not None and "".join(f.buf).isdigit():
                f.buf = None                    # `2>`: the fd number isn't a word
            else:
                end_word(f)
            op = _REDIR_OP.match(run, i).group()
            i += len(op)
            f.redir = op
        elif c in "()":
            end_cmd(f)
            if f.kind == "(":
                if c == "(":
                    f.depth += 1
                elif f.depth:
                    f.depth -= 1
                else:
                    stack.pop()
            i += 1
        elif c in ";&|":
            end_cmd(f)
            i += 1
        else:
            m = _WORD_RUN.match(run, i)
            text(f, m.group() if m else c)
            i = m.end() if m else i + 1
    if len(stack) > 1:
        return failed(n)
    end_cmd(stack[0])
    return cmds, None


def _dq_body(body):
    """A double-quoted body as the shell reads it: `\\<newline>` joins, `\\$ \\` \\" \\\\` unescape."""
    return _DQ_ESCAPE.sub(lambda m: m.group(1) or "", body)


def _is_gitleaks(word):
    """`gitleaks` run bare, from a path (`$tmp/gitleaks`), or as an image (`zricethezav/gitleaks:v8`, `…@sha256:…`,
    `…:v8.30.1@sha256:…`)."""
    return re.sub(r"(?::[\w.-]+)?(?:@sha256:[0-9a-fA-F]+)?$", "", word.rsplit("/", 1)[-1]) == "gitleaks"


def _gitleaks_scan_flags(words):
    """→ (subcommand, verbose, fully redacted) for the first gitleaks scan in one command's `words`, else None. Read
    as gitleaks' Cobra/pflag parser does: flags end at `--`, a value flag's argument (`--report-path x`) is skipped,
    the first other word is the subcommand, and the last of each flag wins; only a bare `--redact` or `--redact=100`
    hides a whole secret (`--redact=<n>` prints 100-n% of it). Linear: each position's subcommand is resolved in one
    right-to-left pass, and the flags are read once, for the scan found."""
    w = len(words)
    sub_at = [None] * (w + 2)           # sub_at[p]: the subcommand gitleaks would read starting at words[p]
    for p in range(w - 1, -1, -1):
        f = words[p]
        sub_at[p] = (None if f == "--" else sub_at[p + 2] if f in _GITLEAKS_VALUE_FLAGS
                     else sub_at[p + 1] if f.startswith("-") else f)
    i = next((i for i, x in enumerate(words) if sub_at[i + 1] in _GITLEAKS_SCANS and _is_gitleaks(x)), None)
    if i is None:
        return None
    verbose = redact = False
    k = i + 1
    while k < w and words[k] != "--":
        f = words[k]
        k += 1
        if f in _GITLEAKS_VALUE_FLAGS:
            k += 1
        elif f in ("-v", "--verbose"):
            verbose = True
        elif f.startswith(("-v=", "--verbose=")):
            verbose = f.split("=", 1)[1] in _GITLEAKS_TRUE
        elif f == "--redact" or f.startswith("--redact="):
            redact = f == "--redact" or f.split("=", 1)[1] == "100"
    return sub_at[i + 1], verbose, redact


def _gitleaks_problem(job, label):
    """Every `gitleaks` scan a step runs passes `--verbose` (or `-v`) and full `--redact` (infra#1200), each command
    read on its own so a comment or a later command can't supply a flag."""
    for s in _steps(job):
        for words in _shell_commands(str(s.get("run") or "")):
            scan = _gitleaks_scan_flags(words)
            if not scan:
                continue
            sub, verbose, redact = scan
            missing = ([] if verbose else ["`--verbose`"]) + ([] if redact else ["`--redact`"])
            if missing:
                return (f"{label} runs `gitleaks {sub}` without {' and '.join(missing)}: pass "
                        f"`--verbose --redact` (a bare `--redact`, which hides the whole secret) so a hit names its "
                        f"file and rule in CI logs without printing the secret")
    return None


def findings(text):
    """→ [(line, rule, message)] for each job that breaks a rule above (rule "noqa" for an invalid `# noqa`, None for a
    workflow that can't be read)."""
    try:
        doc = runnerlint.load(inline_block_scalars(text))
    except (ValueError, IndexError) as e:
        return [(1, None, f"can't be read as a workflow ({e}), so its jobs can't be checked")]
    jobs = runnerlint.jobs(doc)
    try:        # `run: |` with its lines kept, so `gitleaks_flags` reads each command on its own
        raw_jobs = runnerlint.jobs(runnerlint.load(text, exact_blocks=True))
    except (ValueError, IndexError):
        raw_jobs = jobs
    on = runnerlint.triggers(doc)
    filters = runnerlint._list((on.get("workflow_run") or {}).get("branches"))
    on_run, branches = "workflow_run" in on, bool(filters) and not any(_GLOB.search(str(b)) for b in filters)
    prs = tuple(e for e in PR_EVENTS if e in on)
    try:
        reached = _pr_reached(jobs, prs) if prs else set()
    except _TooDeep:
        reached = set(jobs)     # fail closed: each job's own rules read it as one a pull request starts
    out = []
    for jid, job in jobs.items():
        if not job:
            continue
        exempt, noqa_errors = _parse_noqa(text, jid)
        for lno, msg in noqa_errors:
            out.append((lno, "noqa", msg))
        line, label, needs = runnerlint._line_of(text, jid), f"job `{jid}`", runnerlint.needs(job)
        cond = job.get("if") if isinstance(job.get("if"), str) else ""
        if "workflow_run" not in exempt and on_run:
            try:
                ungated = bool(needs) and bool(_UNGATED.search(cond)) and not _needs_gated(cond, needs)
                why = _gate(jid, job, label, branches) if not needs or ungated else None
                if why and needs:
                    why = (f"{label} runs on `always()`/`!cancelled()` even when the job it needs was skipped: "
                           f"every branch of its `if:` must check `needs.<job>.result == 'success'` (or `'failure'`) "
                           f"of a job in its `needs:`, or hold the gate itself — {why.split(': ', 1)[1]}")
            except _TooDeep:
                why = _too_deep(label, "its `if:`")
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
                            ("pr_secrets", lambda: _secrets_problem(job, doc, label, prs) if jid in reached else None),
                            ("setup_if", lambda: _setup_if_problem(job, label)),
                            ("gitleaks_flags", lambda: _gitleaks_problem(raw_jobs.get(jid, job), label)),
                            ("ci_priority", lambda: _priority_problem(jid, job, label) if jid in reached and
                             "pull_request" in prs else None)):
            try:
                why = check() if rule not in exempt else None
            except _TooDeep:
                why = _too_deep(label, "an expression it reads")
            if why:
                out.append((line, rule, why))
    return out


def _too_deep(label, what):
    return (f"{label}: {what} nests deeper than {runnerlint.MAX_DEPTH} levels (of `(` or `||`), so this rule can't "
            f"read it: flatten it (projects#3576)")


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
        if p.is_dir():          # the cross-file rules read a repo's workflows together
            by_name = {f.name: f for f in wfs}
            found += [f"{by_name[n]}:{line}: {msg}" for n, line, _, msg in
                      master_findings({n: f.read_text(errors="replace") for n, f in by_name.items()})]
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
