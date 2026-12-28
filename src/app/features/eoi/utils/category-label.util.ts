/** Category as shown in tables (the master stores it with a "Category I:" style prefix). */
export function categoryLabel(value: string | undefined): string {
  if (!value || value === 'NA' || value === '-') return '-';
  const cleaned = value.replace(/^Category\s+[I|V|X|0-9]+:\s*/i, '').trim();
  const upper = cleaned.toUpperCase();
  if (upper === 'RAJKVIK') return 'Rajvik';
  if (upper === 'SAMARTH') return 'Samarth';
  if (upper === 'SAKSHM' || upper === 'SAKSHAM') return 'Saksham';
  return cleaned || '-';
}
