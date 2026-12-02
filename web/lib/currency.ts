export function formatQAR(amount: number | string | null | undefined): string {
  const numeric = amount == null || amount === '' ? 0 : typeof amount === 'string' ? Number(amount) : amount;
  const safe = Number.isFinite(numeric) ? numeric : 0;
  const formatted = new Intl.NumberFormat('en-QA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `QAR ${formatted}`;
}
