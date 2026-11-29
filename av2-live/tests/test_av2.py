"""Runtime contracts. Model replies here are fixtures, not model evaluations."""
from pathlib import Path
import contextlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import unittest

PACKAGE=Path(__file__).resolve().parents[1]
CLI=PACKAGE/"av2.py"

class AV2(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home=Path(self.temp.name)/"pilot"
        subprocess.run([sys.executable,str(PACKAGE/"example/setup.py"),str(self.home)],check=True,capture_output=True)
        self.repo=self.home/"checkout"
        self.state=self.home/"state"
        self.policy=self.home/"policy.json"
        self.artifact=self.repo/"dist/checkout.json"
    def args(self,*args):
        return [sys.executable,str(CLI),"--repo",str(self.repo),"--state",str(self.state),"--policy",str(self.policy),*args]
    def run_av(self,*args,code=0):
        r=subprocess.run(self.args(*args),capture_output=True,text=True,timeout=10)
        self.assertEqual(r.returncode, code, r.stdout+r.stderr)
        return r.stdout+r.stderr
    def discover(self):
        self.run_av("discover")
        return json.loads((self.state/"request.json").read_text())
    def plan(self, request, *, expectation=8970, path=("order","totalHuf"), id_="expected-total"):
        out=self.home/"model-plan.json"
        out.write_text(json.dumps({"version":request["version"],"requestId":request["requestId"],"summary":"Watch the requirement.",
            "sources":["docs/checkout.md"],"questions":[],"proposals":[{"id":id_,"path":path,"equals":expectation,
            "reason":"Covers documented behavior in the exact candidate.", "source":"docs/checkout.md"}]}))
        return str(out)
    def test_discover_and_stale_model(self):
        one=self.discover()
        self.assertIn(".github/workflows/checkout.yml",one["inventory"]["pipelines"])
        self.assertIn("test_order.py",one["inventory"]["tests"])
        self.artifact.write_text('{"order":{"totalHuf":1}}')
        self.assertIn("Discovery is stale",self.run_av("submit",self.plan(one),"--host","fixture",code=2))
    def test_cited_model_and_regression_hold(self):
        out=self.run_av("submit",self.plan(self.discover(),expectation=1990,path=("order","shippingHuf"),id_="expected-shipping"),"--host","fixture",code=2)
        self.assertIn("QA_CANDIDATE_FAILED_REVIEW_REQUIRED",out)
        self.run_av("promote","1","expected-shipping","--reason","Test fixture only")
        self.run_av("resume","--reason","Confirm expected blocking regression in CI")
        out=self.run_av("--phase","ci","check",code=2)
        self.assertIn("REGRESSION_FAILED",out)
        self.assertIn("paused",self.run_av("--phase","ci","check",code=2))
        self.artifact.write_text(json.dumps({"order":{"totalHuf":8970,"shippingHuf":1990}}))
        self.run_av("resume","--reason","Verified corrected bytes")
        self.assertIn("CHECKS_PASSED",self.run_av("--phase","ci","check"))
    def test_rejects_unknown_citation(self):
        req=self.discover()
        f=Path(self.plan(req)); d=json.loads(f.read_text());d["sources"]=["unseen.md"];f.write_text(json.dumps(d))
        self.assertIn("unknown path",self.run_av("submit",str(f),"--host","fixture",code=2))
    def test_verify_rejects_old_artifact(self):
        receipt=self.home/"report.json"
        self.run_av("--phase","ci","--output",str(receipt),"check")
        self.run_av("--phase","ci","verify",str(receipt))
        self.artifact.write_bytes(self.artifact.read_bytes()+b"\n")
        self.run_av("--phase","ci","verify",str(receipt),code=2)
    def test_optional_independent_development_evidence(self):
        dev=self.home/"dev.json"
        self.run_av("--output",str(dev),"submit",self.plan(self.discover()),"--host","fixture")
        self.run_av("--phase","ci","--development-receipt",str(dev),"check")
        self.artifact.write_bytes(self.artifact.read_bytes()+b"\n")
        self.assertIn("MISSING_OR_STALE_DEVELOPMENT_REVIEW",self.run_av("--phase","ci","--development-receipt",str(dev),"check",code=2))
    def test_denies_unapproved_execution(self):
        d=json.loads(self.policy.read_text());d["trustedCheckout"]=False;self.policy.write_text(json.dumps(d))
        self.assertIn("TEST_EXECUTION_NOT_APPROVED",self.run_av("--phase","ci","check",code=2))
    def test_dirty_checkout_cannot_be_ci_result(self):
        (self.repo/"build.py").write_text("def order(): return {}\n")
        self.assertIn("UNVERIFIABLE_CHECKOUT",self.run_av("--phase","ci","check",code=2))
    def test_watch_notices_worktree_change(self):
        self.discover(); output=self.state/"request.json"
        prev=json.loads(output.read_text())["requestId"]
        with subprocess.Popen(self.args("watch","--seconds","2"),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as proc:
            try:
                (self.repo/"docs/checkout.md").write_text("Changed proposal notes.\n")
                for _ in range(60):
                    if json.loads(output.read_text())["requestId"] != prev:
                        break
                    time.sleep(.1)
                else:
                    self.fail("no new request from watcher")
            finally:
                proc.terminate(); proc.wait(timeout=5)
    def test_wrong_ci_checkout_holds(self):
        self.assertIn("WRONG_COMMIT",self.run_av("--phase","ci","--expected-commit","no-such-commit","check",code=2))

if __name__ == "__main__":
    unittest.main()
