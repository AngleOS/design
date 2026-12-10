#!/usr/bin/env python3
"""Copied from AngleOS/angle-ai's .github/scripts/react-doctor-summary.py at
AngleOS/angle-ai@4f883f946 (angle-ai#6360's head).

The `react-doctor` job's summary: React Doctor's JSON report (`--json-out`) as Markdown for $GITHUB_STEP_SUMMARY.
Advisory: it always exits 0, and says so when the scan wrote no report or failed (angle-ai#6340, #6342).

    react-doctor-summary.py <report.json> <scope>     (scope: what the job scanned, e.g. "changed since abc1234")

How to read the report: AngleOS/angle-ai's kb/React Doctor.md (GUIDE). The same file in every repo that
runs the scan, from .github/workflows/react-doctor.yml (angle-ai: ci.yml).
"""
import json
import os
import sys

GUIDE = "https://github.com/AngleOS/angle-ai/blob/master/kb/React%20Doctor.md"
# Rows in the table; the rest are in the artifact. Titles are cut to one line.
MAX_ROWS = 50
MAX_TITLE = 120
# The report is the CLI's, about the PR's own files; bound it before reading anyway.
MAX_BYTES = 32 << 20


def cell(text, limit=MAX_TITLE):
    text = " ".join(str(text or "").split())
    if len(text) > limit:
        text = text[: limit - 1] + "…"
    return text.replace("\\", "\\\\").replace("|", "\\|").replace("`", "'")


def count(n, noun):
    return f"{n} {noun}" + ("" if n == 1 else "s")


def summary(report, scope, root):
    head = f"### React Doctor (advisory, {cell(scope)})\n\n"
    if report is None:
        return head + "The scan wrote no readable report: see the step's log.\n"
    error = report.get("error")
    if error:
        return head + f"The scan failed: {cell(error.get('message'), 300)}\n"
    rows = []
    for project in report.get("projects") or []:
        where = os.path.relpath(project.get("directory") or ".", root)
        for d in project.get("diagnostics") or []:
            rows.append((d.get("severity") != "error", where, d))
    if not rows:
        return head + "No findings.\n"
    errors = sum(1 for warn, _, _ in rows if not warn)
    files = len({(where, d.get("filePath")) for _, where, d in rows})
    out = [head, f"**{count(errors, 'error')}, {count(len(rows) - errors, 'warning')}** in {count(files, 'file')}. "
           f"Advisory: nothing here fails CI. How to read it: [React Doctor]({GUIDE}).\n\n",
           "| | Rule | Where | What |\n|---|---|---|---|\n"]
    rows.sort(key=lambda r: (r[0], r[1], r[2].get("filePath") or "", r[2].get("line") or 0))
    for warn, where, d in rows[:MAX_ROWS]:
        path = os.path.normpath(os.path.join(where, d.get("filePath") or ""))   # a root project: no "./"
        out.append(f"| {'warning' if warn else '**error**'} | `{cell(d.get('rule'), 80)}` "
                   f"| `{cell(path, 160)}:{int(d.get('line') or 0)}` | {cell(d.get('title'))} |\n")
    if len(rows) > MAX_ROWS:
        out.append(f"\n…and {len(rows) - MAX_ROWS} more in the `react-doctor` artifact.\n")
    return "".join(out)


def main(argv):
    path, scope = argv[1], argv[2]
    report = None
    try:
        if os.path.getsize(path) <= MAX_BYTES:
            with open(path, encoding="utf-8") as f:
                report = json.load(f)
    except (OSError, ValueError):
        pass
    if not isinstance(report, dict):
        report = None
    print(summary(report, scope, os.getcwd()), end="")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
