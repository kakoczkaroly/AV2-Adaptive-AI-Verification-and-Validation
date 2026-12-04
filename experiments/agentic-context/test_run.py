import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import run

class Trial(unittest.TestCase):
    def test_matrix_with_model_double(self):
        def fake_model(_model,_backend,messages,**_):
            payload=json.loads(messages[-1]["content"])
            if "catalog" in payload:
                if any(run.CLAUSE in e["text"] for e in payload["excerpts"]):
                    return json.dumps(dict(requestId=payload["requestId"],action="ready",reads=[]))
                return json.dumps(dict(requestId=payload["requestId"],action="read",
                                       reads=[dict(path=run.SOURCE,startLine=40)]))
            req=payload["request"]
            row=req["coverage"][0]
            check=run.GOOD if run.GOOD in row["reviewedChecks"] else None
            return json.dumps(dict(requestId=req["requestId"],coverage=[
                {k:row[k] for k in ("id","revision","source","clause")}|
                dict(check=check,reason="Control",gapTest=None if check else
                     dict(steps=["Retry the charge"], expected="Exactly one debit"))]))
        with tempfile.TemporaryDirectory() as tmp:
            home=Path(tmp)/"trial"
            root,base=run.fixture(home)
            args=SimpleNamespace(model="fixture",backend="ollama")
            with patch.object(run.av2,"model_json",fake_model):
                rows={(s,a):run.once(root,base,home,s,a,args)
                      for s in ("reviewed","missing-check") for a in ("fixed","exact","agentic")}
            self.assertEqual(len({r["commit"] for r in rows.values()}),1)
            for (s,a),r in rows.items():
                self.assertFalse(r["deploymentAuthorized"])
                self.assertIsNone(r["error"], r)
                self.assertTrue(all(c["status"]=="PASS" for c in r["tests"]),r)
                self.assertEqual(r["matchesExpected"],a!="fixed", r)
                self.assertEqual(r["modelCalls"],3 if a=="agentic" else 1)
                self.assertEqual(r["verdict"],"COVERED" if s=="reviewed" and a!="fixed" else "HOLD")
