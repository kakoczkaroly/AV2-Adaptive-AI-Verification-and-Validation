"""Exercise the real AV² process on GitHub's isolated, no-deploy hosted runner."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

PKG=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser()
p.add_argument("destination")
a=p.parse_args()
home=Path(a.destination).resolve()
subprocess.run([sys.executable,str(PKG/"example/setup.py"),str(home)],check=True)
repo=home/"checkout"
state=home/"state"
artifact=repo/"dist/checkout.json"
suite=home/"suite.json"
suite.write_text(json.dumps([{"id":"checkout-total","path":["order","totalHuf"],"equals":8970,"source":"docs/checkout.md"}]))
def git(*args):
    return subprocess.check_output(["git","-C",str(repo),*args],text=True).strip()
def command(*args,code=0):
    out=subprocess.run([sys.executable,str(PKG/"av2.py"),"--repo",str(repo),"--state",str(state),
      "--policy",str(home/"policy.json"),*map(str,args)],capture_output=True,text=True)
    print(out.stdout+out.stderr,flush=True)
    if out.returncode!=code:
        raise SystemExit(f"Expected exit {code}, saw {out.returncode}")
def ci(*args,code=0):
    return command("--phase","ci","--suite",suite,"--expected-commit",git("rev-parse","HEAD"),*args,code=code)
good=home/"pass.json"
bad=home/"hold.json"
ci("--output",good,"check")
ci("verify",good)
script=repo/"build.py"
script.write_text(script.read_text().replace("2 * 3490 + 1990","2 * 3490 + 1020"))
git("add","build.py")
git("-c","user.name=AV2 CI","-c","user.email=av2-ci@example.invalid","commit","-qm","Plant checkout regression for hosted QA proof")
subprocess.run([sys.executable,"build.py"],cwd=repo,check=True)
ci("verify",good,code=2)
ci("--output",bad,"check",code=2)
ci("check",code=2)
g,h=[json.loads(f.read_text()) for f in (good,bad)]
assert g["verdict"]=="PASS" and h["verdict"]=="HOLD"
assert g["commit"]!=h["commit"] and g["artifactSha256"]!=h["artifactSha256"]
assert h["reason"]=="TEST_FAILED_OR_ERROR"
assert g["suiteSha256"]==h["suiteSha256"]
result={"kind":"hosted-deterministic-proof", "modelUsed":False, "deployment":False,
        "checks":["fixed candidate passes","stale PASS rejected","broken candidate returns exit 2","HOLD survives new process"],
        "pass":{"subjectCommit":g["commit"],"artifact":g["artifactSha256"]},
        "hold":{"subjectCommit":h["commit"],"artifact":h["artifactSha256"]},
        "runner":g["ci"]}
(home/"summary.json").write_text(json.dumps(result,indent=2))
print(json.dumps(result))
