import { describe, it, expect } from 'vitest';
import { formatPaymentDate, formatRupees, toPaymentTransaction } from './payment-transaction.util';

describe('toPaymentTransaction', () => {
  it('maps a completed backend transaction to a Payment History row', () => {
    const row = toPaymentTransaction({
      prn: 'PRN100',
      amount: 1000,
      paymentAmount: 1000,
      purpose: 'EOI Processing Fee',
      status: 'Success',
      statusText: 'Success',
      rppTxnId: 'RPP555',
      paymentMode: 'UPI',
      createdAt: '2026-09-08T05:00:00',
      completedAt: '2026-09-08T06:00:00'
    });
    expect(row.id).toBe('PRN100');
    expect(row.paymentRef).toBe('RPP555');
    expect(row.appRef).toBe('PRN100');
    expect(row.description).toBe('EOI Processing Fee');
    expect(row.amount).toBe(1000);
    expect(row.amountFormatted).toBe(formatRupees(1000));
    expect(row.paymentMode).toBe('UPI');
    expect(row.status).toBe('Success');
    expect(row.date).toBe(formatPaymentDate('2026-09-08T06:00:00'));
  });

  it('falls back to the PRN, the base amount and the creation date for an open payment', () => {
    const row = toPaymentTransaction({ prn: 'PRN200', amount: 50, status: 'Initiated', createdAt: '2026-09-08T05:00:00' });
    expect(row.paymentRef).toBe('PRN200');
    expect(row.appRef).toBeUndefined();
    expect(row.amount).toBe(50);
    expect(row.paymentMode).toBe('-');
    expect(row.status).toBe('Initiated');
    expect(row.date).toBe(formatPaymentDate('2026-09-08T05:00:00'));
  });

  it('survives an empty record', () => {
    const row = toPaymentTransaction(null);
    expect(row.amount).toBe(0);
    expect(row.date).toBe('-');
    expect(row.description).toBe('Payment');
  });
});

describe('formatPaymentDate', () => {
  it('reads a zone-less API timestamp as UTC', () => {
    expect(formatPaymentDate('2026-09-08T06:00:00')).toBe(formatPaymentDate('2026-09-08T06:00:00Z'));
  });

  it('returns a dash for missing or invalid values', () => {
    expect(formatPaymentDate(undefined)).toBe('-');
    expect(formatPaymentDate('not a date')).toBe('-');
  });

  it('uses DD-Mon-YYYY, hh:mm AM/PM', () => {
    expect(formatPaymentDate('2026-09-08T06:05:00Z')).toMatch(/^\d{2}-[A-Z][a-z]{2}-2026, \d{2}:\d{2} (AM|PM)$/);
  });
});
