"""Run the CLI against two local model protocol doubles; no trained model is claimed."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from unittest.mock import patch

PKG = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(PKG))
import av2
import agentic_context

CLAUSE = "The generated JSON has an order.totalHuf integer."
PATH = "docs/checkout.md"
LINE = 63

class AgenticContext(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        home = self.home = Path(temp.name)/"pilot"
        subprocess.run([sys.executable,str(PKG/"example/setup.py"),str(home)],check=True,capture_output=True)
        self.repo=home/"checkout"
        self.state=home/"state"
        self.file=home/"policy.json"
        f=self.repo/PATH
        f.write_text(("Archive section. "+"x"*95+"\n")*62+CLAUSE+"\n",encoding="utf-8")
        (self.repo/".env.local").write_text("PRIVATE_VALUE=never-share")
        self.git("add",PATH,".env.local")
        self.git("commit","-qm","Move operative requirement beyond initial excerpt")
        self.commit=subprocess.check_output(["git","-C",str(self.repo),"rev-parse","HEAD"],text=True).strip()
        self.cfg=json.loads(self.file.read_text())
        self.cfg["agenticContext"]=True
        self.cfg["share"].append("*")
        self.cfg["coverage"]=[{ "id":"total", "revision":"2", "source":PATH,
          "sourceSha256":self.digest(PATH), "clause":CLAUSE,
          "reviewedChecks":{"existing-checkout":{"test_order.py":self.digest("test_order.py")}}}]
        self.save_policy()
        self.receipt=home/"receipt.json"

    def git(self,*args):
        subprocess.run(["git","-C",str(self.repo),"-c","user.name=Unit Test",
                        "-c","user.email=test@example.invalid",*args],check=True,capture_output=True)

    def digest(self,path):
        return hashlib.sha256((self.repo/path).read_bytes()).hexdigest()

    def save_policy(self):
        self.file.write_text(json.dumps(self.cfg))

    def cmd(self,*args):
        return ["--repo",str(self.repo),"--state",str(self.state),"--policy",str(self.file),
                "--expected-commit",self.commit,"--phase","ci","--output",str(self.receipt),*args]

    def model(self, backend, scenario):
        events=[]
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*_): pass
            def do_POST(server):
                payload=json.loads(server.rfile.read(int(server.headers["Content-Length"])))
                messages=payload["messages"]
                user=messages[-1]["content"]
                outer={"requestId":"invalid"}
                if messages[0]["content"]==agentic_context.SYSTEM:
                    event=json.loads(user)
                    events.append(event)
                    self.assertNotIn(".env.local",event["catalog"])
                    schema=payload["format"] if backend=="ollama" else payload["response_format"]["schema"]
                    self.assertEqual(schema["properties"]["requestId"]["enum"],[event["requestId"]])
                    self.assertEqual(event["coverage"][0]["reviewedCheckSources"],
                                     {} if scenario=="unmapped" else {"existing-checkout":["test_order.py"]})
                    self.assertNotIn("never-share",user)
                    n=len(events)
                    outer={"requestId":event["requestId"],"action":"ready","reads":[]}
                    if scenario=="denied":
                        outer.update(action="read",reads=[{"path":".env.local","startLine":1}])
                    elif scenario=="missing":
                        outer.update(action="missing")
                    elif scenario in ("success","unmapped") and n==1:
                        self.assertFalse(any(CLAUSE in e["text"] for e in event["excerpts"]))
                        outer.update(action="read",reads=[{"path":PATH,"startLine":LINE}])
                    elif scenario in ("success","unmapped") and n==2:
                        self.assertTrue(any(CLAUSE in e["text"] for e in event["excerpts"]))
                    elif scenario=="last_usable_batch" and n <= 2:
                        self.assertFalse(any(CLAUSE in e["text"] for e in event["excerpts"]))
                        outer.update(action="read",reads=[{"path":PATH,"startLine":15 if n==1 else LINE}])
                    elif scenario=="last_usable_batch" and n==3:
                        self.assertTrue(any(CLAUSE in e["text"] for e in event["excerpts"]))
                    elif scenario=="budget":
                        outer.update(action="read",reads=[{"path":PATH,"startLine":LINE-n}])
                elif "coverage as an array" in messages[0]["content"]:
                    event=json.loads(user)["request"]
                    row=event["coverage"][0]
                    check=None if scenario=="unmapped" else "existing-checkout"
                    gap={"steps":["Read the generated JSON."],"expected":"Total is an integer."} if check is None else None
                    outer={"requestId":event["requestId"],"coverage":[
                           {k:row[k] for k in ("id","revision","source","clause")}|
                           {"check":check,"reason":"Matched against the pinned requirement.","gapTest":gap}]}
                elif backend=="ollama":
                    event=json.loads(user)
                    outer={k:event[k] for k in ("version","requestId")}|{
                        "summary":"Reviewed checkout.","sources":[PATH],"questions":[],"proposals":[]}
                else:
                    outer={"decision":"covered","key":"-","expected":None,
                           "evidence_file":PATH,"reason":"Existing test is available."}
                txt=json.dumps(outer)
                response={"message":{"content":txt}} if backend=="ollama" else {"choices":[{"message":{"content":txt}}]}
                body=json.dumps(response).encode()
                server.send_response(200)
                server.send_header("Content-Length",str(len(body)))
                server.end_headers()
                server.wfile.write(body)
        with HTTPServer(("127.0.0.1",0),Handler) as server:
            t=threading.Thread(target=server.serve_forever,daemon=True)
            t.start()
            real_post=av2.local_model_post
            def fixture_post(url,data):
                return real_post("http://127.0.0.1:"+str(server.server_port)+"/"+url.split("/",3)[3],data)
            try:
                with patch.object(av2,"local_model_post",fixture_post), patch.object(sys,"argv",
                        ["av2.py",*self.cmd("ai","--ollama" if backend=="ollama" else "--llama","fixture")]):
                    code=av2.main()
            finally:
                server.shutdown()
                t.join()
        return code,json.loads(self.receipt.read_text()),events

    def verify(self):
        with patch.object(sys,"argv",["av2.py",*self.cmd("verify",str(self.receipt))]):
            return av2.main()

    def assert_retrieved(self, backend):
        code,r,events=self.model(backend,"success")
        self.assertEqual(code,0)
        self.assertEqual(len(events),2)
        self.assertEqual(r["contextRetrieval"],{"status":"ready","steps":[
                    {"path":PATH,"startLine":LINE,"sha256":self.digest(PATH)}]})
        self.assertEqual(r["acceptanceCoverage"][0]["status"],"COVERED")
        self.assertFalse(r["deploymentAuthorized"])
        self.assertEqual(self.verify(),0)
        r["contextRetrieval"]["steps"][0]["sha256"]="0"*64
        r["contextEvidenceSha256"]=av2.sha(av2.canon(r["contextRetrieval"]))
        self.receipt.write_text(json.dumps(r))
        self.assertEqual(self.verify(),2)

    def test_ollama_retrieves_exact_revision_and_verifies(self):
        self.assert_retrieved("ollama")

    def test_llama_retrieves_exact_revision_and_verifies(self):
        self.assert_retrieved("llama")

    def test_bad_path_holds_without_tests_or_content(self):
        code,r,_=self.model("ollama","denied")
        self.assertEqual((code,r["reason"],r["tests"]),(2,"AGENTIC_CONTEXT_INCOMPLETE",[]))
        self.assertEqual(r["contextRetrieval"],{"status":"unavailable","steps":[],
                         "reason":"UNAPPROVED_OR_INVALID_RANGE","round":1})
        self.assertNotIn("never-share",json.dumps(r))

    def test_round_budget_holds(self):
        code,r,events=self.model("ollama","budget")
        self.assertEqual((code,len(events),r["contextRetrieval"]["status"]),(2,3,"budget_exhausted"))
        self.assertEqual([e["canRead"] for e in events],[True,True,False])
        self.assertEqual([e["startLine"] for e in r["contextRetrieval"]["steps"]],[LINE-1,LINE-2])
        self.assertEqual(r["tests"],[])

    def test_last_usable_batch_reaches_final_decision(self):
        code,r,events=self.model("ollama","last_usable_batch")
        self.assertEqual([e["canRead"] for e in events],[True,True,False])
        self.assertEqual([e["startLine"] for e in r["contextRetrieval"]["steps"]],[15,LINE])
        self.assertEqual((code,r["contextRetrieval"]["status"],r["acceptanceCoverage"][0]["status"]),
                         (0,"ready","COVERED"))
        self.assertFalse(r["deploymentAuthorized"])
        self.assertEqual(self.verify(),0)

    def test_missing_stops_without_execution(self):
        code,r,events=self.model("ollama","missing")
        self.assertEqual((code,len(events),r["contextRetrieval"]["status"]),(2,1,"missing"))
        self.assertEqual(r["tests"],[])

    def test_context_does_not_convert_green_to_business_coverage(self):
        self.cfg["coverage"][0]["reviewedChecks"]={}
        self.save_policy()
        code,r,_=self.model("ollama","unmapped")
        self.assertEqual((code,r["tests"][0]["status"]),(2,"PASS"))
        self.assertEqual(r["acceptanceCoverage"][0]["status"],"PROPOSED_GAP_TEST_NEEDS_REVIEW")

    def test_bare_ci_does_not_bypass_agentic_context(self):
        with patch.object(sys,"argv",["av2.py",*self.cmd("check")]):
            self.assertEqual(av2.main(),2)
        r=json.loads(self.receipt.read_text())
        self.assertEqual(r["contextRetrieval"]["status"],"local_model_required")
        self.assertEqual(r["tests"],[])

    def test_denied_reviewed_source_is_not_disclosed(self):
        import acceptance
        secret = "credentials.note"
        policy=self.cfg["coverage"]
        digest="a"*64
        policy[0]["reviewedChecks"]["existing-checkout"][secret]=digest
        files={"test_order.py":self.digest("test_order.py"),secret:digest}
        result=acceptance.request_rows(policy,[],files,["existing-checkout"],
                                       lambda path:path=="test_order.py")
        self.assertEqual(result[0]["reviewedCheckSources"],{"existing-checkout":["test_order.py"]})
        self.assertNotIn(secret,json.dumps(result))

    def test_malformed_model_decision_has_safe_reason(self):
        def malformed(_):
            raise json.JSONDecodeError("sensitive content", "raw model text", 0)
        q={"requestId":"x","commit":"y","phase":"ci","changed":[],"coverage":[],"excerpts":[]}
        _, trace=agentic_context.collect(q,[],lambda *_: self.fail("unexpected read"),malformed)
        self.assertEqual(trace,{"status":"unavailable","steps":[],"reason":"MODEL_NOT_JSON","round":1})
