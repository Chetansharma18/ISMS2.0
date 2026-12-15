import { describe, expect, it } from 'vitest';
import { appealStatusLabel, fileSize, istDate, toAppeal, toAppealPage, toAppealRows, windowError } from './appeals.util';

describe('appeals.util', () => {
  it('reads a page of appeals in any envelope', () => {
    expect(toAppealPage({ items: [{ id: 1 }], totalCount: 7, totalPages: 2 })).toEqual({ items: [{ id: 1 }], totalCount: 7, totalPages: 2 });
    expect(toAppealPage({ data: { Items: [{ id: 2 }], TotalCount: 1, TotalPages: 1 } }).items).toEqual([{ id: 2 }]);
    expect(toAppealPage([{ id: 3 }]).totalCount).toBe(1);
    expect(toAppealPage(null)).toEqual({ items: [], totalCount: 0, totalPages: 1 });
  });

  it('reads one appeal', () => {
    expect(toAppeal({ data: { id: 5 } })).toEqual({ id: 5 });
    expect(toAppeal({ id: 6 })).toEqual({ id: 6 });
    expect(toAppeal({})).toBeNull();
  });

  it('labels statuses and numbers rows', () => {
    expect(appealStatusLabel('AwaitingResponse')).toBe('Awaiting Response');
    expect(appealStatusLabel('Redecided')).toBe('Re-decided');
    expect(appealStatusLabel('SomethingNew')).toBe('Something New');
    const rows = toAppealRows([{ id: 1, status: 'Submitted' } as never, { id: 2, status: 'Closed' } as never], 10);
    expect(rows.map(r => [r.sNo, r.statusLabel])).toEqual([[11, 'Submitted'], [12, 'Closed']]);
  });

  it('checks the response window', () => {
    expect(windowError('', '2026-01-02')).toBe('Choose the start and end dates.');
    expect(windowError('2026-01-05', '2026-01-02')).toContain('on or after');
    expect(windowError('2026-01-01', '2026-01-15')).toBeNull();
    expect(windowError('2026-01-01', '2026-01-16')).toContain('15 days');
  });

  it('formats dates and sizes', () => {
    expect(istDate(0, new Date('2026-01-01T20:00:00Z'))).toBe('2026-01-02');
    expect(istDate(2, new Date('2026-01-01T00:00:00Z'))).toBe('2026-01-03');
    expect(fileSize(0)).toBe('');
    expect(fileSize(2048)).toBe('2.0 KB');
  });
});
