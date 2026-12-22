import { describe, expect, it } from 'vitest';
import { APPEAL_STATUSES, appealStatusLabel, fileSize, toAppeal, toAppealPage, toAppealRows } from './appeals.util';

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
    expect(APPEAL_STATUSES.map(s => s.value)).toEqual(['Submitted', 'Accepted', 'Rejected', 'Redecided', 'Closed']);
    expect(appealStatusLabel('Redecided')).toBe('Re-decided');
    expect(appealStatusLabel('SomethingNew')).toBe('Something New');
    const rows = toAppealRows([{ id: 1, status: 'Submitted' } as never, { id: 2, status: 'Closed' } as never], 10);
    expect(rows.map(r => [r.sNo, r.statusLabel])).toEqual([[11, 'Submitted'], [12, 'Closed']]);
  });

  it('formats sizes', () => {
    expect(fileSize(0)).toBe('');
    expect(fileSize(2048)).toBe('2.0 KB');
  });
});
