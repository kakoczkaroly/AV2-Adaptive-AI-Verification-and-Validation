import json
from pathlib import Path

def order():
    return {"order": {"totalHuf": 2 * 3490 + 1990}}

if __name__ == "__main__":
    target = Path("dist/checkout.json")
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(order()), encoding="utf-8")
