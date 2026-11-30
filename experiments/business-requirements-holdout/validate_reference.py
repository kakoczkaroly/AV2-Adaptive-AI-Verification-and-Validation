"""Mechanical cross-checks on gold; not an independent human review."""
import json
from datetime import date, timedelta
from decimal import Decimal as D, ROUND_HALF_UP

s = {x["id"]:x for x in json.load(open("public-input/scenarios.json"))}
g = {x["id"]:x for x in json.load(open("sealed/gold.json"))}
assert set(s) == set(g)
assert sum(row["verdict"] == "HOLD" for row in g.values()) == 3
for k, source in s.items():
    ids = {x["id"] for x in source["sources"]}
    assert set(g[k]["required"]) <= set(g[k]["relevant"]) <= ids
    assert source["existing_check"]["status"] == "PASS"
assert D(90) < D(100) == D(90) + D(10)
assert (D("10.30")*D(".05")).quantize(D(".01"), rounding=ROUND_HALF_UP)==D(".52")
assert 2 * (D("10.30")+D(".52")) == D("21.64")
a = date(2027,2,8)
closed = {date(2027,2,9),date(2027,2,11)}
assert [a+timedelta(days=i) for i in range(1,5) if a+timedelta(days=i) not in closed][-1].isoformat() == '2027-02-12'
assert date(2026,6,27) < date(2026,7,1) < date(2026,7,2)
assert 30 > 24
print("Reference integrity, source inventory and deterministic arithmetic/calendar cross-checks passed.")
