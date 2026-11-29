"""Copy the example into a new sandbox and make an initial real Git commit."""
from pathlib import Path
import argparse
import json
import shutil
import subprocess
import sys

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("destination")
a=p.parse_args()
home=Path(a.destination).resolve()
home.mkdir(parents=True,exist_ok=False)
repo=home/"checkout"
shutil.copytree(Path(__file__).parent,repo,ignore=shutil.ignore_patterns("setup.py","dist","__pycache__"))
def cmd(*args):
    subprocess.run(args,cwd=repo,check=True)
cmd("git","init","-q")
cmd("git","add",".")
cmd("git","-c","user.name=AV2 example","-c","user.email=av2-example@example.invalid","commit","-qm","Checkout contract round 1")
cmd(sys.executable,"build.py")
policy={
    "version":"av2.live/v1","trustedCheckout":True,"artifact":"dist/checkout.json",
    "share":[".github/workflows/checkout.yml","docs/checkout.md","build.py","test_order.py"],
    "answers":{"scope":"Isolated, local synthetic checkout. Existing test runs without external access. Keep deploy disabled."},
    "tests":[{"id":"existing-checkout","argv":[sys.executable,"test_order.py"],
              "phases":["proposal","development","ci","monitor"]}]
}
(home/"policy.json").write_text(json.dumps(policy,indent=2),encoding="utf-8")
print(home)
