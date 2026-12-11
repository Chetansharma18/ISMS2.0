import { PaymentTransaction } from '../../../core/models/payment-transaction.model';

/** One record of GET /api/payments/transactions (backend `PaymentTransactionResponse`). */
export interface PaymentTransactionApiRow {
  prn?: string;
  amount?: number;
  paymentAmount?: number | null;
  purpose?: string;
  status?: string;
  statusText?: string;
  rppTxnId?: string | null;
  paymentMode?: string | null;
  createdAt?: string;
  completedAt?: string | null;
  udf1?: string | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "08-Sep-2026, 11:30 AM" in the browser's time zone; '-' when the value is missing or not a date. */
export function formatPaymentDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  // The API sends UTC without a zone suffix: read it as UTC.
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return '-';
  const h = d.getHours();
  const time = `${String(h % 12 || 12).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  return `${String(d.getDate()).padStart(2, '0')}-${MONTHS[d.getMonth()]}-${d.getFullYear()}, ${time}`;
}

/** "₹ 2,000.00" */
export function formatRupees(amount: number): string {
  return `₹ ${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Turns a backend transaction into a Payment History row. */
export function toPaymentTransaction(raw: unknown): PaymentTransaction {
  const row = (raw ?? {}) as PaymentTransactionApiRow;
  const amount = Number(row.paymentAmount ?? row.amount ?? 0) || 0;
  const prn = row.prn ?? '';
  return {
    id: prn,
    paymentRef: row.rppTxnId || prn,
    description: row.purpose || 'Payment',
    category: 'Other',
    amount,
    amountFormatted: formatRupees(amount),
    paymentMode: row.paymentMode || '-',
    date: formatPaymentDate(row.completedAt ?? row.createdAt),
    status: (row.statusText || row.status || 'Pending') as PaymentTransaction['status'],
    receiptName: `Receipt-${prn}`,
    appRef: row.rppTxnId ? prn : undefined
  };
}
