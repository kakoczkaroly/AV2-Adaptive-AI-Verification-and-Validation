// Local first-order mutation operators for this small JS grammar.
// Every match is discovered in the input; no completed mutant is stored.
export function generate(source) {
  const limits = [...new Set(source.match(/\b\d+\b/g) ?? [])];
  const rules = [
    ['comparison', / < /g, () => [' <= ', ' > ', ' >= ']],
    ['threshold', /\b\d+\b/g, m => [String(Number(m)-1), String(Number(m)+1), '0']],
    ['logic', /\|\|/g, () => ['&&']],
    ['equality', /===/g, () => ['!==']],
    ['decision literal', /'(?:approved|pending|rejected|paid)'/g,
      m => ["'approved'", "'pending'", "'rejected'", "'paid'"].filter(x => x !== m)],
    ['payment call', /pay\(amount\);/g, m => ['', m+' '+m, 'pay(amount+1);', ...limits.map(limit => 'pay(Math.min(amount,'+limit+'));')]],
    ['payment before return', /return '(?:pending|rejected|paid)';/g,
      m => ['{ pay(amount); '+m+' }']]
  ];
  const mutants = [];
  for (const [operator, pattern, replacements] of rules) {
    for (const match of source.matchAll(pattern)) {
      for (const replacement of replacements(match[0])) {
        const index = match.index;
        mutants.push({id:'M'+String(mutants.length+1).padStart(2,'0'), operator, index,
          before:match[0], after:replacement, source:source.slice(0,index)+replacement+source.slice(index+match[0].length)});
      }
    }
  }
  return mutants;
}

