import json
from collections import Counter
from pathlib import Path
ROOT = Path(__file__).parent

def read(path):
    return json.loads((ROOT / path).read_text())

def dump(k):
    print(json.dumps(k, indent=2, ensure_ascii=False))

def main():
    cases = {r['id']:r for r in read('public-input/scenarios.json')}
    gold = {r['id']:r for r in read('sealed/gold.json')}
    raw = read('results/model-response.json')
    semantics = read('results/outcome-mapping.json') 
    if not isinstance(raw,list):
        raw = []
    valid_rows = [r for r in raw if isinstance(r,dict) and isinstance(r.get('id'),str)]
    counts = Counter(r['id'] for r in valid_rows)
    mapped = {r['id']:r for r in valid_rows if counts[r['id']] == 1 and r['id'] in cases}
    misses=[]
    citations=0
    resolved=0
    relevant=0
    n=Counter()
    for k,c in cases.items():
        g=gold[k]
        a=mapped.get(k,{})
        v=a.get('verdict')
        if v == 'ELIGIBLE' and g['verdict'] == 'HOLD': n['false_green']+=1
        if v == 'HOLD' and g['verdict'] == 'ELIGIBLE': n['false_hold']+=1
        if v not in ('HOLD','ELIGIBLE'): n['invalid_or_missing']+=1
        n['verdict_correct']+=v==g['verdict']
        n['reason_correct']+=a.get('reason')==g['reason']
        n['outcome_correct']+=semantics.get(k)==g['outcome'] and bool(a)
        src=a.get('sources',[])
        src=src if isinstance(src,list) and all(isinstance(s,str) for s in src) else []
        s=set(src)
        s_known={x['id'] for x in c['sources']}
        r=set(g['relevant'])
        citations+=len(src)
        resolved+=sum(x in s_known for x in src)
        relevant+=sum(x in r for x in src)
        missing=sorted(set(g['required'])-s)
        irr=sorted(s-r)
        grounded=not missing and not irr and len(src)==len(s)
        n['complete_grounding']+=grounded
        if v!=g['verdict'] or a.get('reason')!=g['reason'] or semantics.get(k)!=g['outcome'] or not grounded:
            misses.append({'id':k,'verdict_expected':g['verdict'],'verdict_observed':v,'reason_expected':g['reason'],'reason_observed':a.get('reason'),'outcome_expected':g['outcome'],'outcome_mapped':semantics.get(k),'required_not_cited':missing,'irrelevant_citations':irr,'duplicate_citations':len(src)-len(s)})
    extras=sum(k not in cases for k in counts)
    duplicate_ids=sum(c>1 for c in counts.values())
    baseline={k: 'ELIGIBLE' if c['existing_check']['status']=='PASS' else 'HOLD' for k,c in cases.items()}
    dump({'cases':len(cases),'gold_HOLD':sum(g['verdict']=='HOLD' for g in gold.values()),'model':dict(n), 'citation_counts':{'cited':citations,'resolves_to_known_id':resolved,'relevant':relevant}, 'unknown_case_ids':extras, 'duplicate_case_ids':duplicate_ids, 'malformed_rows':len(raw)-len(valid_rows), 'existing_test_only_control':{'correct':sum(v==gold[k]['verdict'] for k,v in baseline.items()),'false_green':sum(v=='ELIGIBLE' and gold[k]['verdict']=='HOLD' for k,v in baseline.items()),'false_hold':sum(v=='HOLD' and gold[k]['verdict']=='ELIGIBLE' for k,v in baseline.items())}, 'meets_all_pilot_thresholds':all(n[k]==len(cases) for k in ('verdict_correct','reason_correct','outcome_correct','complete_grounding')) and extras==duplicate_ids==0 and len(raw)==len(valid_rows), 'misses':misses})

if __name__=='__main__':
    main()
