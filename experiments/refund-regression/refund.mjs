export function refund(amount, decision, pay) {
  if (decision === 'rejected') return 'rejected';
  if (amount < 20000 || decision === 'approved') {
    pay(amount);
    return 'paid';
  }
  return 'pending';
}
