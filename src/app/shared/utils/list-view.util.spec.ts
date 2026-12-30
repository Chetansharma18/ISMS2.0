import { describe, expect, it } from 'vitest';
import type { TableColumn } from '../components/table/table.types';
import {
  auditAwareColumns,
  auditDate,
  auditFieldsIn,
  auditDatesOf,
  dateRangeQuery,
  defaultShownColumns,
  filterByDateRange,
  isDateRangeActive,
  rowsHaveDate,
  visibleColumns,
  withAuditColumns,
  withAuditDates,
  withAvailableAuditColumns
} from './list-view.util';

const cols: TableColumn[] = [
  { key: 'sNo', label: 'S.No.' },
  { key: 'name', label: 'Name' },
  { key: 'action', label: 'Action', type: 'custom' }
];

describe('audit dates', () => {
  it('reads a backend time without a zone as UTC', () => {
    expect(auditDate('2026-12-17T08:21:00')?.toISOString()).toBe('2026-12-17T08:21:00.000Z');
    expect(auditDate('2026-12-17T08:21:00Z')?.toISOString()).toBe('2026-12-17T08:21:00.000Z');
    expect(auditDate('')).toBeNull();
    expect(auditDate('not a date')).toBeNull();
  });

  it('finds created / updated times under the usual API names', () => {
    expect(auditDatesOf({ createdAt: '2026-01-01T00:00:00', updated_at: '2026-02-01T00:00:00' }))
      .toEqual({ createdAt: '2026-01-01T00:00:00', updatedAt: '2026-02-01T00:00:00' });
    expect(auditDatesOf({ name: 'x' })).toEqual({});
  });

  it('carries the backend actor SSO IDs with the dates', () => {
    expect(auditDatesOf({ createdBySsoId: 'ADMIN', lastModifiedBySsoId: ' PRIYA.MATHUR ', createdAt: 'x' }))
      .toEqual({ createdAt: 'x', createdBySsoId: 'ADMIN', lastModifiedBySsoId: 'PRIYA.MATHUR' });
  });

  it('adds the dates to a mapped row without overwriting its own', () => {
    const raw = { createdAt: '2026-01-01T00:00:00', updatedAt: '2026-02-01T00:00:00' };
    expect(withAuditDates({ id: '1' }, raw)).toEqual({ id: '1', ...raw });
    expect(withAuditDates({ id: '1', createdAt: 'kept' }, raw)).toEqual({ id: '1', createdAt: 'kept', updatedAt: raw.updatedAt });
  });
});

describe('audit columns', () => {
  const audit = ['createdAt', 'createdBySsoId', 'updatedAt', 'lastModifiedBySsoId'];

  it('are four separate columns before the Action column, hidden by default, once', () => {
    const withAudit = withAuditColumns(cols);
    expect(withAudit.map(c => c.key)).toEqual(['sNo', 'name', ...audit, 'action']);
    expect(withAudit.filter(c => c.defaultHidden).map(c => c.key)).toEqual(audit);
    expect(withAuditColumns(withAudit)).toHaveLength(7);
    expect(defaultShownColumns(withAudit)).toEqual([]);
  });

  it('say under the header what the cells hold', () => {
    const optional = withAuditColumns(cols).filter(c => c.hideable);
    expect(optional.map(c => [c.label, c.subLabel])).toEqual([
      ['Created At', 'DD/MM/YYYY, hh:mm AM/PM'],
      ['Created By', 'SSO ID'],
      ['Updated At', 'DD/MM/YYYY, hh:mm AM/PM'],
      ['Updated By', 'SSO ID']
    ]);
  });

  it('show dates as DD/MM/YYYY, hh:mm AM/PM and actors as the SSO ID', () => {
    const [createdAt, createdBy] = withAuditColumns(cols).filter(c => c.hideable);
    const local = new Date(Date.UTC(2026, 2, 5, 12, 7));
    const hh = String(local.getHours() % 12 || 12).padStart(2, '0');
    const mm = String(local.getMinutes()).padStart(2, '0');
    const day = String(local.getDate()).padStart(2, '0');
    expect(createdAt.format!('2026-03-05T12:07:00', {}, 0)).toBe(`${day}/03/2026, ${hh}:${mm} ${local.getHours() < 12 ? 'AM' : 'PM'}`);
    expect(createdAt.format!(null, {}, 0)).toBe('-');
    expect(createdBy.format!('ADMIN', {}, 0)).toBe('ADMIN');
    expect(createdBy.format!(1000, {}, 0)).toBe('1000');
    expect(createdBy.format!(null, {}, 0)).toBe('-');
  });

  it('show only the ticked optional columns', () => {
    const withAudit = withAuditColumns(cols);
    expect(visibleColumns(withAudit, []).map(c => c.key)).toEqual(['sNo', 'name', 'action']);
    expect(visibleColumns(withAudit, ['updatedAt', 'createdBySsoId']).map(c => c.key))
      .toEqual(['sNo', 'name', 'createdBySsoId', 'updatedAt', 'action']);
  });

  it('are left out when no row has the value', () => {
    const withAudit = withAuditColumns(cols);
    const rows = [{ createdAt: '2026-01-01T00:00:00' }];
    expect(rowsHaveDate(rows, 'createdAt')).toBe(true);
    expect(rowsHaveDate(rows, 'updatedAt')).toBe(false);
    expect(withAvailableAuditColumns(withAudit, rows).map(c => c.key)).toEqual(['sNo', 'name', 'createdAt', 'action']);
  });

  it('offer Created By / Updated By only with the Audit Log permission', () => {
    const withAudit = withAuditColumns(cols);
    const rows = [{ createdAt: '2026-01-01T00:00:00', createdBySsoId: 'ADMIN', lastModifiedBySsoId: '' }];
    expect(auditFieldsIn(rows)).toEqual(['createdAt', 'createdBySsoId']);
    expect(withAvailableAuditColumns(withAudit, rows, true).map(c => c.key))
      .toEqual(['sNo', 'name', 'createdAt', 'createdBySsoId', 'action']);
    expect(withAvailableAuditColumns(withAudit, rows, false).map(c => c.key)).toEqual(['sNo', 'name', 'createdAt', 'action']);
  });

  it('keep the columns seen before when a filter leaves no rows', () => {
    expect(auditAwareColumns(withAuditColumns(cols), new Set(['createdAt', 'lastModifiedBySsoId']), true).map(c => c.key))
      .toEqual(['sNo', 'name', 'createdAt', 'lastModifiedBySsoId', 'action']);
  });
});

describe('date range filter', () => {
  // Midday UTC is the same day in every time zone the portal is used in.
  const rows = [
    { id: 1, createdAt: '2026-03-01T12:00:00', updatedAt: null },
    { id: 2, createdAt: '2026-03-05T12:00:00', updatedAt: '2026-03-20T12:00:00' },
    { id: 3, createdAt: '2026-03-10T12:00:00', updatedAt: '' },
    { id: 4 }
  ];
  const ids = (list: { id: number }[]) => list.map(r => r.id);

  it('keeps every row while no day is set', () => {
    expect(isDateRangeActive({ field: 'createdAt', from: '', to: '' })).toBe(false);
    expect(ids(filterByDateRange(rows, { field: 'createdAt', from: '', to: '' }))).toEqual([1, 2, 3, 4]);
  });

  it('includes both ends and leaves rows without the date out', () => {
    expect(ids(filterByDateRange(rows, { field: 'createdAt', from: '2026-03-05', to: '2026-03-10' }))).toEqual([2, 3]);
    expect(ids(filterByDateRange(rows, { field: 'createdAt', from: '2026-03-05', to: '' }))).toEqual([2, 3]);
    expect(ids(filterByDateRange(rows, { field: 'createdAt', from: '', to: '2026-03-01' }))).toEqual([1]);
  });

  it('accepts the ends in either order', () => {
    expect(ids(filterByDateRange(rows, { field: 'createdAt', from: '2026-03-10', to: '2026-03-05' }))).toEqual([2, 3]);
  });

  it('uses the creation time as "last updated" of a record never edited', () => {
    expect(ids(filterByDateRange(rows, { field: 'updatedAt', from: '2026-03-15', to: '' }))).toEqual([2]);
    expect(ids(filterByDateRange(rows, { field: 'updatedAt', from: '2026-03-01', to: '2026-03-10' }))).toEqual([1, 3]);
  });

  it('turns into API query values: start of the first day, start of the day after the last', () => {
    const start = (y: number, m: number, d: number) => new Date(y, m - 1, d).toISOString();
    expect(dateRangeQuery({ field: 'createdAt', from: '2026-03-01', to: '' })).toEqual({ createdFrom: start(2026, 3, 1) });
    expect(dateRangeQuery({ field: 'updatedAt', from: '2026-03-01', to: '2026-03-31' }))
      .toEqual({ updatedFrom: start(2026, 3, 1), updatedTo: start(2026, 4, 1) });
    expect(dateRangeQuery({ field: 'createdAt', from: '2026-03-31', to: '2026-03-01' }))
      .toEqual({ createdFrom: start(2026, 3, 1), createdTo: start(2026, 4, 1) });
    expect(dateRangeQuery({ field: 'createdAt', from: '', to: '' })).toEqual({});
  });
});
