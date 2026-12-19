"""Offline tests for react-doctor-summary.py: recorded shapes of React Doctor 0.9.23's JSON report, and its wiring in
react-doctor.yml. The same file in every repo that runs the scan (AngleOS/angle-ai#6342); run by that workflow.
Copied from AngleOS/angle-ai's .github/scripts/test_react_doctor_summary.py at
AngleOS/angle-ai@4f883f946 (angle-ai#6360's head).

    python3 .github/scripts/test_react_doctor_summary.py
"""
import contextlib
import importlib.util
import io
import json
import os
import tempfile
import unittest

HERE = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location("react_doctor_summary", os.path.join(HERE, "react-doctor-summary.py"))
rds = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rds)

ROOT = "/w/repo"


def diagnostic(rule="no-impure-state-updater", severity="error", path="src/a.tsx", line=6, title="Impure updater"):
    return {"plugin": "react-doctor", "rule": rule, "severity": severity, "filePath": path, "line": line,
            "title": title, "message": "…", "category": "Bugs"}


def report(*projects, error=None):
    return {"schemaVersion": 1, "mode": "baseline", "ok": error is None, "error": error,
            "projects": [{"directory": f"{ROOT}/{d}", "diagnostics": diags} for d, diags in projects]}


def run(content):
    """Runs main on a report file holding `content` (None: no file); returns its exit code and output."""
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, "react-doctor.json")
        if content is not None:
            with open(path, "w", encoding="utf-8") as f:
                f.write(content if isinstance(content, str) else json.dumps(content))
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = rds.main(["react-doctor-summary.py", path, "changed since abc1234"])
    return code, out.getvalue()


class Summary(unittest.TestCase):
    def test_a_finding_shows_with_its_project_path(self):
        text = rds.summary(report(("apps/web", [diagnostic()])), "changed since abc1234", ROOT)
        self.assertIn("advisory, changed since abc1234", text)
        self.assertIn("**1 error, 0 warnings** in 1 file.", text)
        self.assertIn("| **error** | `no-impure-state-updater` | `apps/web/src/a.tsx:6` | Impure updater |", text)

    def test_a_project_at_the_repo_root_has_no_dot_prefix(self):
        text = rds.summary({"projects": [{"directory": ROOT, "diagnostics": [diagnostic()]}]}, "full", ROOT)
        self.assertIn("| `src/a.tsx:6` |", text)

    def test_errors_come_first_across_projects(self):
        text = rds.summary(report(("apps/site", [diagnostic(severity="warning", rule="w")]),
                                  ("apps/web", [diagnostic(rule="e")])), "full", ROOT)
        self.assertLess(text.index("`e`"), text.index("`w`"))
        self.assertIn("**1 error, 1 warning** in 2 files.", text)

    def test_no_findings(self):
        self.assertIn("No findings.", rds.summary(report(), "full", ROOT))
        self.assertIn("No findings.", rds.summary(report(("apps/web", [])), "full", ROOT))

    def test_the_table_stops_at_its_cap(self):
        diags = [diagnostic(line=i) for i in range(rds.MAX_ROWS + 7)]
        text = rds.summary(report(("apps/web", diags)), "full", ROOT)
        self.assertEqual(text.count("| **error** |"), rds.MAX_ROWS)
        self.assertIn("…and 7 more in the `react-doctor` artifact.", text)

    def test_cells_cant_break_the_table(self):
        d = diagnostic(path="src/a|b`.tsx", title="x | y\n\nz" + "!" * 500)
        row = [l for l in rds.summary(report(("apps/web", [d])), "full", ROOT).splitlines() if "error**" in l][0]
        self.assertEqual(row.count(" | "), 3)
        self.assertIn("a\\|b'.tsx", row)
        self.assertIn("x \\| y z", row)
        self.assertLess(len(row), 500)

    def test_a_failed_scan_says_so(self):
        text = rds.summary(report(error={"message": "Diff base branch is not a valid git ref"}), "full", ROOT)
        self.assertIn("The scan failed: Diff base branch is not a valid git ref", text)


class Main(unittest.TestCase):
    def test_always_exits_0(self):
        for content in (None, "", "{not json", "[]", "null", report(("apps/web", [diagnostic()]))):
            with self.subTest(content=str(content)[:20]):
                code, out = run(content)
                self.assertEqual(code, 0)
                self.assertIn("### React Doctor", out)

    def test_a_missing_or_broken_report_points_at_the_log(self):
        for content in (None, "{not json", "[]"):
            with self.subTest(content=content):
                self.assertIn("no readable report", run(content)[1])

    def test_an_oversized_report_is_not_read(self):
        old = rds.MAX_BYTES
        rds.MAX_BYTES = 10
        try:
            self.assertIn("no readable report", run(report(("apps/web", [diagnostic()])))[1])
        finally:
            rds.MAX_BYTES = old


# FLEET (react-doctor non-blocking): goes once the fleet workflow lint has that rule (AngleOS/projects#1762).
class Wiring(unittest.TestCase):
    def workflow(self):
        with open(os.path.join(HERE, "..", "workflows", "react-doctor.yml"), encoding="utf-8") as f:
            return f.read()

    def test_the_scan_pins_the_cli_and_never_blocks(self):
        scan = self.workflow().partition("\n      - name: react doctor\n")[2].partition("\n      - name:")[0]
        self.assertIn("continue-on-error: true", scan)
        self.assertIn("npx --yes react-doctor@0.9.23 .", scan)
        for flag in ("--blocking none", "--no-score", "--no-telemetry", "--json-out"):
            self.assertIn(flag, scan)

    def test_the_summary_and_artifact_follow_the_scan(self):
        wf = self.workflow()
        self.assertIn('react-doctor-summary.py "$RUNNER_TEMP/react-doctor.json"', wf)
        self.assertIn('>> "$GITHUB_STEP_SUMMARY"', wf)
        self.assertIn("name: react-doctor\n          path: ${{ runner.temp }}/react-doctor.json", wf)

    def test_a_change_to_its_own_files_scans_whole(self):
        wf = self.workflow()
        for f in ("doctor.config.json", ".github/workflows/react-doctor.yml", ".github/scripts/react-doctor-summary.py"):
            with self.subTest(f=f):
                self.assertIn(f, wf.partition("git diff --quiet")[2].partition("then")[0])


if __name__ == "__main__":
    unittest.main()
