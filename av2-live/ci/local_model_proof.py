"""Run the real AV² watcher against a live model and an isolated checkout.

Requires an independently started localhost model. No fixture responses, paid
API, production systems, or deployment. The test operator approves two known
acceptance requirements inside the synthetic scenario only.
"""
import argparse
import json
from pathlib import Path
import subprocess as sp
import sys
import time

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("destination", help="New directory, distinct from a real repo")
m = p.add_mutually_exclusive_group(required=True)
m.add_argument("--llama")
m.add_argument("--ollama")
p.add_argument("--deadline", type=int, default=180, help="Seconds per model round")
a = p.parse_args()
PKG = Path(__file__).resolve().parents[1]
dest = Path(a.destination).resolve()
sp.run([sys.executable, str(PKG / "example/setup.py"), str(dest)], check=True)
repo, state = dest / "checkout", dest / "state"
artifact = repo / "dist/checkout.json"
backend = ["--llama", a.llama] if a.llama else ["--ollama", a.ollama]

def git(*args):
    return sp.check_output(["git", "-C", str(repo), *args], text=True).strip()

def commit(message):
    git("add", ".")
    git("-c", "user.name=AV2 model pilot", "-c", "user.email=av2@example.invalid", "commit", "-qm", message)
    sp.run([sys.executable, "build.py"], cwd=repo, check=True)
    return git("rev-parse", "HEAD")

def cmd(*args):
    return [sys.executable, str(PKG / "av2.py"), "--repo", str(repo), "--state", str(state),
            "--policy", str(dest / "policy.json"), *map(str, args)]

def run(*args, exitcode=0):
    r = sp.run(cmd(*args), capture_output=True, text=True, timeout=20)
    print(r.stdout + r.stderr, flush=True)
    if r.returncode != exitcode:
        raise RuntimeError(f"Expected exit {exitcode}, got {r.returncode}: {args}")

def records():
    return [json.loads(x.read_text()) for x in sorted((state / "runs").glob("*.json"))]

def wait_for(test):
    limit = time.monotonic() + a.deadline
    while time.monotonic() < limit:
        result = test()
        if result:
            return result
        time.sleep(.25)
    status = state / "worker-status.json"
    raise RuntimeError("Expected watcher evidence not observed. Last status: " +
                       (status.read_text() if status.exists() else "none"))

def model_receipt(commit_id):
    return wait_for(lambda: next((r for r in records()
                                 if r["commit"] == commit_id and r["phase"] == "development"
                                 and not r["dirty"] and r["modelOrigin"]), None))

def recorded_proposal(r, path, expected, status):
    test = next((x for x in r["review"]["proposals"] if x["path"] == path
                 and type(x["equals"]) is type(expected) and x["equals"] == expected), None)
    if not test or not any(row["id"] == test["id"] and row["status"] == status for row in r["candidateTests"]):
        raise RuntimeError("Model did not propose and execute the expected assertion: " + json.dumps(r["review"]))
    return test["id"]

def stop(process):
    if process.poll() is None:
        process.kill()
        process.wait(timeout=5)

doc = repo / "docs/checkout.md"
build = repo / "build.py"
doc.write_text("# Checkout acceptance\nThe receipt is JSON. order.totalHuf must equal 8970. "
               "The existing test asserts order.totalHuf only. The receipt must always have "
               "order.currency equal to the string HUF. No existing test covers order.currency.\n")
build.write_text(build.read_text().replace("+ 1990}}", '+ 1990, "currency": "HUF"}}'))
first = commit("Require a currency on the receipt")

with (dest / "worker.log").open("w") as log:
    w = sp.Popen(cmd("watch", "--seconds", 3, *backend), stdout=log, stderr=sp.STDOUT)
    try:
        r1 = model_receipt(first)
        if r1["verdict"] != "PASS":
            raise RuntimeError("Initial correct artifact did not pass")
        id1 = recorded_proposal(r1, ["order", "currency"], "HUF", "PASS")
        run("promote", r1["round"], id1, "--reason", "Pilot operator confirmed the documented currency requirement.")
        doc.write_text("# Checkout acceptance, revision 2\nThe receipt is JSON. order.shippingHuf must equal "
                       "the integer 1990. The shipping amount is not asserted by the existing test or approved suite. "
                       "order.totalHuf must equal 8970 and is already asserted by the existing test. "
                       "order.currency must equal the string HUF and is already covered by the approved AV2 suite.\n")
        build.write_text(build.read_text().replace('"currency": "HUF"', '"currency": "HUF", "shippingHuf": 199'))
        second = commit("Add a faulty shipping line while retaining correct total and currency")
        r2 = model_receipt(second)
        id2 = recorded_proposal(r2, ["order", "shippingHuf"], 1990, "FAIL")
        if r2["verdict"] != "HOLD" or not any(x["id"] == id1 and x["status"] == "PASS" for x in r2["tests"]):
            raise RuntimeError("Missing HOLD or old regression was not retained")
        if not any(x["id"] == "existing-checkout" and x["status"] == "PASS" for x in r2["tests"]):
            raise RuntimeError("Independent existing test did not remain green")
        if r1["artifactSha256"] == r2["artifactSha256"]:
            raise RuntimeError("Both receipts point at the same artifact")
    finally:
        stop(w)
    n = len(records())
    w = sp.Popen(cmd("watch", "--seconds", 3, *backend), stdout=log, stderr=sp.STDOUT)
    try:
        def hold_after_restart():
            v=json.loads((state/"worker-status.json").read_text())
            return v["pid"]==w.pid and v["health"]=="WAITING_FOR_HUMAN"
        wait_for(hold_after_restart)
        time.sleep(3.25)
        if len(records()) != n:
            raise RuntimeError("Restart bypassed HOLD")
    finally:
        stop(w)

run("promote", r2["round"], id2, "--reason", "Pilot operator confirmed shipping should be 1990, not 199.")
run("resume", "--reason", "Run CI against the same bad artifact using the approved regression.")
run("--phase", "ci", "--expected-commit", second, "check", exitcode=2)
bad = records()[-1]
if bad["reason"] != "REGRESSION_FAILED" or bad["artifactSha256"] != r2["artifactSha256"]:
    raise RuntimeError("Independent CI did not reject the exact defective artifact")
build.write_text(build.read_text().replace('"shippingHuf": 199}', '"shippingHuf": 1990}'))
third = commit("Fix the shipping line")
run("resume", "--reason", "Pilot operator allows retest of the fixed version.")
good = dest / "ci-good.json"
run("--phase", "ci", "--expected-commit", third, "--output", good, "check")
run("--phase", "ci", "verify", good)
artifact.write_bytes(artifact.read_bytes() + b"\n")
run("--phase", "ci", "verify", good, exitcode=2)
report = {"type": "av2.real-local-model-proof/v1", "mode": backend, "deployment": False,
          "rounds": [{k:r[k] for k in ("round","commit","artifactSha256","verdict","reason",
                                       "modelOrigin","review","tests","candidateTests")} for r in (r1,r2)],
          "postApproval": [{"verdict":bad["verdict"],"commit":bad["commit"],"artifactSha256":bad["artifactSha256"]},
                           {k:v for k,v in json.loads(good.read_text()).items() if k in ("verdict","commit","artifactSha256")}],
          "restart_kept_hold": True, "stale_green_rejected": True}
(dest / "proof-summary.json").write_text(json.dumps(report,indent=2)+"\n")
print("Verified genuine model-assisted two-revision QA, restart HOLD and fixed CI.")
