"""Offline tests for react-doctor-summary.py: recorded shapes of React Doctor 0.9.23's JSON report.
Run by react-doctor.yml; that workflow's non-blocking wiring is enforced fleet-wide by
`.github/scripts/workflow-lint/workflowlint.py` (`react_doctor`).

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


if __name__ == "__main__":
    unittest.main()
