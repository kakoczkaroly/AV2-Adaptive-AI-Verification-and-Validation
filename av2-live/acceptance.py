"""Independent, opt-in changed acceptance coverage. No execution from model input."""
import re

ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}\Z")
DIGEST = re.compile(r"[a-f0-9]{64}\Z")
FIELDS = {"id", "revision", "source", "sourceSha256", "clause", "reviewedChecks"}

def _str(value, length):
    return type(value) is str and bool(value.strip()) and len(value) <= length

def _matches(pattern, value):
    return type(value) is str and bool(pattern.fullmatch(value))

def validate_policy(data, check_ids):
    if type(data) is not list or not 1 <= len(data) <= 12:
        raise ValueError("coverage must list 1 to 12 changed acceptance criteria")
    seen = set()
    for row in data:
        if (type(row) is not dict or set(row) != FIELDS or not _matches(ID, row["id"])
                or not _str(row["revision"], 120) or not _str(row["source"], 600)
                or not _matches(DIGEST, row["sourceSha256"]) or not _str(row["clause"], 1000)
                or type(row["reviewedChecks"]) is not dict or len(row["reviewedChecks"]) > 12
                or row["id"] in seen):
            raise ValueError("Invalid or duplicate changed acceptance criterion")
        seen.add(row["id"])
        for check, inputs in row["reviewedChecks"].items():
            if (check not in check_ids or type(inputs) is not dict or not 1 <= len(inputs) <= 20
                    or any(not _str(path, 600) or not _matches(DIGEST, digest) for path, digest in inputs.items())):
                raise ValueError("Reviewed coverage needs a known check and pinned test input hashes")

def request_rows(criteria, excerpts, files, active_checks, source_allowed=None):
    sources = {}
    for e in excerpts:
        sources.setdefault(e["path"],[]).append(e)
    result = []
    for row in criteria:
        source_ok = any(e["sha256"] == row["sourceSha256"] and row["clause"] in e["text"]
                        for e in sources.get(row["source"],()))
        reviewed = sorted(check for check, inputs in row["reviewedChecks"].items()
                          if check in active_checks and all(files.get(path) == digest for path, digest in inputs.items()))
        result.append({k: row[k] for k in ("id", "revision", "source", "sourceSha256", "clause")} |
                      {"sourceAvailable": source_ok, "reviewedChecks": reviewed,
                       "reviewedCheckSources": {
                           check: sorted(path for path in row["reviewedChecks"][check]
                                         if source_allowed is not None and source_allowed(path))
                           for check in reviewed}})
    return result

def validate_choices(choices, criteria):
    if type(choices) is not list or len(choices) > len(criteria):
        raise ValueError("Invalid AI coverage list")
    indexed = {}
    known = {row["id"] for row in criteria}
    fields = {"id", "revision", "check", "source", "clause", "reason", "gapTest"}
    for row in choices:
        if (type(row) is not dict or set(row) != fields or not _matches(ID, row["id"])
                or row["id"] not in known or row["id"] in indexed
                or not _str(row["revision"], 120) or not _str(row["source"], 600)
                or not _str(row["clause"], 1000) or not _str(row["reason"], 1500)
                or (row["check"] is not None and not _matches(ID, row["check"]))):
            raise ValueError("Invalid or duplicate AI coverage decision")
        gap = row["gapTest"]
        if row["check"] is None:
            if (type(gap) is not dict or set(gap) != {"steps", "expected"}
                    or type(gap["steps"]) is not list or not 1 <= len(gap["steps"]) <= 8
                    or not all(_str(step, 500) for step in gap["steps"])
                    or not _str(gap["expected"], 700)):
                raise ValueError("Missing steps or expected result for proposed gap test")
        elif gap is not None:
            raise ValueError("A selected check cannot also be a proposed gap test")
        indexed[row["id"]] = row
    return indexed

def assess(criteria, choices, results):
    selected = validate_choices(choices, criteria)
    status = {row["id"]: row["status"] for row in results}
    report = []
    for row in criteria:
        pick = selected.get(row["id"])
        check = pick["check"] if pick else None
        if not row["sourceAvailable"]:
            reason = "SOURCE_MISSING_OR_STALE"
        elif not pick:
            reason = "AI_OMITTED_CRITERION"
        elif any(row[k] != pick[k] for k in ("revision", "source", "clause")):
            reason = "AI_SOURCE_MISMATCH"
        elif check is None:
            reason = "PROPOSED_GAP_TEST_NEEDS_REVIEW"
        elif check not in row["reviewedChecks"]:
            reason = "UNREVIEWED_OR_STALE_TEST_MAPPING"
        elif status.get(check) != "PASS":
            reason = "SELECTED_CHECK_NOT_PASSED"
        else:
            reason = "COVERED"
        report.append({"id": row["id"], "revision": row["revision"], "source": row["source"],
                       "sourceSha256": row["sourceSha256"], "clause": row["clause"],
                       "selectedCheck": check, "selectedResult": status.get(check),
                       "selectionReason": pick["reason"] if pick else None,
                       "gapTest": pick["gapTest"] if pick else None,
                       "reviewedCheckResults": {c: status.get(c) for c in row["reviewedChecks"]},
                       "status": reason})
    return report

GUIDANCE = """For every changed criterion in request.coverage return a row in coverage:
{id, revision, check, source, clause, reason, gapTest}.
Copy its id, revision, source and exact clause. Determine whether an available check
actually exercises that behavior from its source; explain why. Use reviewedCheckSources
to connect the check ID to its test file. If the file contains the relevant assertion,
identify the assertion, not just the check name. Use only a reviewed
check id when evidence supports the match. Do not select checks solely because they
ran or because their id appears in reviewedChecks. If no suitable test, set check to
null and write gapTest as {steps: [manual steps], expected: "observable result"}.
For selected checks use gapTest: null. Gap tests are suggestions, not commands."""
