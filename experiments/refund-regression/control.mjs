// QA truth table. Does not import the product, mutation operators, AV² or the selector.
// Columns are decision inputs; each row fixes all statuses before execution.
const decisions = ['pending', 'approved', 'rejected'];
const groups = [
  [[1, 2, 100, 19998, 19999], ['paid', 'paid', 'rejected']],
  [[20000, 20001, 20002, 50000, 100000], ['pending', 'paid', 'rejected']]
];
export function inspect(subject) {
  const failures = [];
  for (const [amounts, statuses] of groups) {
    for (const amount of amounts) {
      decisions.forEach((decision, index) => {
        const calls = [];
        const status = subject(amount, decision, x => calls.push(x));
        const required = statuses[index];
        const expected = required === 'paid' ? [amount] : [];
        if (status !== required || JSON.stringify(calls) !== JSON.stringify(expected)) {
          failures.push({amount, decision, status, calls, required, expected});
        }
      });
    }
  }
  return failures;
}
