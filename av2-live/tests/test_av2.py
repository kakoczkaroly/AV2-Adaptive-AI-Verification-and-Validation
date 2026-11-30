"""Runtime contracts. Model replies here are fixtures, not model evaluations."""
from pathlib import Path
import contextlib
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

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
    def coverage_config(self, *, mapped=True):
        d=json.loads(self.policy.read_text())
        def digest(name):
            return hashlib.sha256((self.repo/name).read_bytes()).hexdigest()
        row={"id":"total-huf","revision":"checkout:1","source":"docs/checkout.md",
             "sourceSha256":digest("docs/checkout.md"),
             "clause":"The generated JSON has an order.totalHuf integer.",
             "reviewedChecks":{"existing-checkout":{"test_order.py":digest("test_order.py")}} if mapped else {}}
        d["coverage"]=[row]
        self.policy.write_text(json.dumps(d))
        return {k:row[k] for k in ("id","revision","source","clause")}

    def submit_coverage(self, pick, *, code=2):
        self.run_av("--phase","ci","discover")
        req=json.loads((self.state/"request.json").read_text())
        f=Path(self.plan(req))
        d=json.loads(f.read_text())
        d["proposals"]=[]
        d["coverage"]=[] if pick is None else [pick]
        f.write_text(json.dumps(d))
        output=self.home/"coverage-result.json"
        self.run_av("--phase","ci","--output",str(output),"submit",str(f),"--host","fixture",code=code)
        return output,json.loads(output.read_text())

    def test_coverage_green_control_does_not_replace_ai_choice(self):
        self.coverage_config()
        _,r=self.submit_coverage(None)
        [row]=r["acceptanceCoverage"]
        self.assertEqual(row["reviewedCheckResults"],{"existing-checkout":"PASS"})
        self.assertIsNone(row["selectedCheck"])
        self.assertEqual(row["status"],"AI_OMITTED_CRITERION")
        self.assertEqual(r["verdict"],"HOLD")

    def test_coverage_stale_citation_cannot_pass(self):
        row=self.coverage_config()
        row.update(revision="checkout:0",check="existing-checkout",reason="Fixture",gapTest=None)
        _,r=self.submit_coverage(row)
        self.assertEqual(r["acceptanceCoverage"][0]["status"],"AI_SOURCE_MISMATCH")

    def test_coverage_unreviewed_match_cannot_pass(self):
        row=self.coverage_config(mapped=False)
        row.update(check="existing-checkout",reason="Fixture",gapTest=None)
        _,r=self.submit_coverage(row)
        self.assertEqual(r["tests"][0]["status"],"PASS")
        self.assertEqual(r["acceptanceCoverage"][0]["status"],"UNREVIEWED_OR_STALE_TEST_MAPPING")

    def test_coverage_gap_records_manual_draft_but_does_not_promote(self):
        row=self.coverage_config(mapped=False)
        row.update(check=None,reason="No approved shipping coverage.",gapTest={
            "steps":["Build the example checkout.", "Read order.totalHuf."],
            "expected":"The result is the integer 8970."})
        _,r=self.submit_coverage(row)
        a=r["acceptanceCoverage"][0]
        self.assertEqual(a["status"],"PROPOSED_GAP_TEST_NEEDS_REVIEW")
        self.assertEqual(a["gapTest"],row["gapTest"])
        self.assertFalse((self.state/"suite.json").exists())
        self.assertFalse(r["deploymentAuthorized"])

    def test_coverage_reviewed_mapping_and_actual_pass(self):
        row=self.coverage_config()
        row.update(check="existing-checkout",reason="The check asserts the artifact total.",gapTest=None)
        output,r=self.submit_coverage(row,code=0)
        self.assertEqual(r["acceptanceCoverage"][0]["status"],"COVERED")
        self.assertFalse(r["deploymentAuthorized"])
        self.run_av("--phase","ci","verify",str(output))
        r.pop("acceptanceCoverage")
        output.write_text(json.dumps(r))
        self.run_av("--phase","ci","verify",str(output),code=2)

    def test_coverage_pinned_test_change_invalidates_review(self):
        row=self.coverage_config()
        path=self.repo/"test_order.py"
        path.write_text(path.read_text()+"\n# fixture edit\n")
        for args in (("add","test_order.py"),("-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-qm","Change test")):
            subprocess.run(["git",*args],cwd=self.repo,check=True,capture_output=True)
        row.update(check="existing-checkout",reason="Old mapping",gapTest=None)
        _,r=self.submit_coverage(row)
        self.assertEqual(r["acceptanceCoverage"][0]["status"],"UNREVIEWED_OR_STALE_TEST_MAPPING")

    def test_coverage_actual_failed_check_cannot_be_covered(self):
        row=self.coverage_config()
        self.artifact.write_text('{"order":{"totalHuf":0}}')
        row.update(check="existing-checkout",reason="The check asserts the artifact total.",gapTest=None)
        _,r=self.submit_coverage(row)
        self.assertEqual(r["acceptanceCoverage"][0]["status"],"SELECTED_CHECK_NOT_PASSED")


    def test_coverage_model_repairs_omission_in_one_retry(self):
        sys.path.insert(0,str(PACKAGE))
        try:
            import av2
        finally:
            sys.path.pop(0)
        row=self.coverage_config()
        req=self.discover()
        pick={**row,"check":"existing-checkout","reason":"Exact artifact total assertion","gapTest":None}
        def response(rows):
            return {"message":{"content":json.dumps({"requestId":req["requestId"],"coverage":rows})}}
        def base(_req,_model):
            return json.loads(Path(self.plan(req)).read_text())
        with patch.object(av2,"local_model_post",side_effect=[response([]),response([pick])]) as post:
            plan=av2.coverage_model_review(req,"fixture","ollama",base)
        self.assertEqual(post.call_count,2)
        self.assertIn("AI_OMITTED_CRITERION",post.call_args.args[1]["messages"][1]["content"])
        self.assertEqual(av2.review(req,plan)["coverage"],[pick])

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

    def wait_for(self, fn):
        for _ in range(100):
            value=fn()
            if value:
                return value
            time.sleep(.1)
        self.fail("worker did not reach expected state in 10 seconds")

    def test_worker_restarts_without_duplicate_and_keeps_hold(self):
        # Injected model adapter: tests the real watcher/CLI, not model quality.
        stub=self.home/"stub.py"
        stub.write_text("""
import pathlib,sys
sys.path.insert(0,sys.argv.pop(1))
import av2
def adapter(req,model):
    return {"version":req["version"],"requestId":req["requestId"],"summary":"Fixture review",
            "sources":["docs/checkout.md"],"questions":[],
            "proposals":[{"id":"new-regression","path":["order","totalHuf"],"equals":8970,
            "reason":"Fixture candidate","source":"docs/checkout.md"}]}
av2.model_review=adapter
sys.exit(av2.main())
""")
        def spawn():
            args=self.args("watch","--seconds","2","--ollama","test-stub")
            return subprocess.Popen([sys.executable,str(stub),str(PACKAGE),*args[2:]],
                                    stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        def status(health):
            p=self.state/"worker-status.json"
            if p.exists():
                value=json.loads(p.read_text())
                if value["health"]==health:return value
        def records():
            return sorted((self.state/"runs").glob("*.json"))
        with spawn() as p:
            try:
                self.wait_for(lambda:len(records())==1 and (self.state/"watch-checkpoint.json").exists())
                self.assertIn("already active",self.run_av("watch","--seconds","2",code=2))
            finally:
                p.kill();p.wait(timeout=4)
        with spawn() as p:
            try:
                self.wait_for(lambda: (d:=status("READY")) and d["pid"]==p.pid)
                time.sleep(2.2)
                self.assertEqual(len(records()),1)
                self.artifact.write_text('{"order":{"totalHuf":1}}')
                self.wait_for(lambda: len(records())==2 and status("WAITING_FOR_HUMAN"))
            finally:
                p.kill();p.wait(timeout=4)
        with spawn() as p:
            try:
                self.wait_for(lambda:(d:=status("WAITING_FOR_HUMAN")) and d["pid"]==p.pid)
                self.assertTrue((self.state/"hold.json").exists())
                self.assertEqual(len(records()),2)
                self.artifact.write_text('{"order":{"totalHuf":8970}}')
                self.run_av("resume","--reason","operator confirmed corrected candidate")
                self.wait_for(lambda:len(records())==3 and status("READY"))
            finally:
                p.kill();p.wait(timeout=4)

    def test_worker_retries_when_ai_unavailable(self):
        stub=self.home/"retry.py"
        stub.write_text("""
import pathlib,sys
sys.path.insert(0,sys.argv.pop(1))
flag=pathlib.Path(sys.argv.pop(1))
import av2
def adapter(req,model):
    if not flag.exists(): raise OSError("model offline")
    return {"version":req["version"],"requestId":req["requestId"],"summary":"Fixture response",
            "sources":[],"questions":[],"proposals":[]}
av2.model_review=adapter
sys.exit(av2.main())
""")
        flag=self.home/"model-online"
        args=self.args("watch","--seconds","2","--ollama","test-stub")
        def status(health):
            p=self.state/"worker-status.json"
            return p.exists() and json.loads(p.read_text())["health"]==health
        with subprocess.Popen([sys.executable,str(stub),str(PACKAGE),str(flag),*args[2:]],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) as p:
            try:
                self.wait_for(lambda:status("DEGRADED"))
                self.assertEqual(len(list((self.state/"runs").glob("*.json"))),0)
                flag.touch()
                self.wait_for(lambda:status("READY"))
                self.assertEqual(len(list((self.state/"runs").glob("*.json"))),1)
            finally:
                p.kill();p.wait(timeout=4)

    def test_llama_bridge_uses_local_server_and_binds_response(self):
        sys.path.insert(0,str(PACKAGE))
        try:
            import av2
        finally:
            sys.path.pop(0)
        req=self.discover()
        raw={"decision":"assert","key":"order.totalHuf","expected":8970,
             "evidence_file":"docs/checkout.md","reason":"Documented total"}
        def fake(body):
            return {"choices":[{"message":{"content":json.dumps(body)}}]}
        with patch.object(av2,"local_model_post",return_value=fake(raw)) as server:
            reviewed=av2.review(req,av2.llama_review(req,"fixture-alias"))
            self.assertEqual(server.call_args.args[0],"http://127.0.0.1:8080/v1/chat/completions")
            self.assertIn("order.totalHuf",server.call_args.args[1]["messages"][1]["content"])
        self.assertEqual(reviewed["requestId"],req["requestId"])
        self.assertEqual(reviewed["proposals"][0]["path"],["order","totalHuf"])
        self.assertEqual(reviewed["proposals"][0]["equals"],8970)
        excerpt=next(e for e in req["excerpts"] if e["path"]=="docs/checkout.md")
        excerpt["text"]="order.totalHuf must equal the integer 8970."
        self.assertEqual(av2.reconcile_integer_requirement(req,"order.totalHuf","integer 8970","docs/checkout.md"),8970)
        self.assertEqual(av2.reconcile_integer_requirement(req,"order.totalHuf","integer 8170","docs/checkout.md"),"integer 8170")
        excerpt["text"]+=" order.totalHuf must equal the integer 8000."
        self.assertEqual(av2.reconcile_integer_requirement(req,"order.totalHuf","integer 8970","docs/checkout.md"),"integer 8970")
        with patch.object(av2,"local_model_post",return_value=fake({**raw,"expected":{}})):
            with self.assertRaisesRegex(ValueError,"scalar"):
                av2.llama_review(req,"fixture-alias")
        with patch.object(av2,"local_model_post",return_value=fake({**raw,"key":"../outside"})):
            with self.assertRaisesRegex(ValueError,"JSON output key"):
                av2.llama_review(req,"fixture-alias")
        with patch.object(av2,"local_model_post",return_value=fake({**raw,"evidence_file":"unseen.md"})):
            with self.assertRaisesRegex(ValueError,"approved source"):
                av2.llama_review(req,"fixture-alias")

if __name__ == "__main__":
    unittest.main()
