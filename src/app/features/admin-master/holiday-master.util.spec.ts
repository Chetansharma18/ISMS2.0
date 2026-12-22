import { describe, expect, it } from 'vitest';
import { holidayListParams, toHolidayItem, toHolidayRequest } from './holiday-master.util';

const ROW = {
  id: 4, date: '2027-03-22', day: 'Monday', name: 'Holi', kind: 'Other', isActive: true,
  createdBy: 'admin', createdAt: '2026-12-14T06:00:00', updatedBy: null, updatedAt: null, concurrencyStamp: 'abc'
};

describe('holiday master util', () => {
  it('turns a backend holiday into a row with its own edit / status actions', () => {
    const item = toHolidayItem(ROW, 2);
    expect(item).toMatchObject({
      id: '4', sNo: 3, date: '2027-03-22', dateText: '22/03/2027', day: 'Monday', name: 'Holi',
      kind: 'Other', kindLabel: 'Other (gazetted / state)', status: 'Active', concurrencyStamp: 'abc'
    });
    expect(item.updatedText).toBe('admin · 14/12/2026');
    expect(item.actions['edit']).toEqual({ method: 'PUT', url: '/api/holidays/4' });
    expect(item.actions['status']).toEqual({ method: 'PATCH', url: '/api/holidays/4/status' });
    expect(toHolidayItem({ ...ROW, isActive: false, kind: 'National' }).kindLabel).toBe('National');
    expect(toHolidayItem({ ...ROW, isActive: false }).status).toBe('Inactive');
  });

  it('sends date / name / kind, and the stamp of the row being edited', () => {
    expect(toHolidayRequest({ date: '2027-03-22', name: ' Holi ', kind: '' }, null)).toEqual({ date: '2027-03-22', name: 'Holi', kind: 'Other' });
    expect(toHolidayRequest({ date: '2027-03-22T00:00:00', name: 'Holi', kind: 'National' }, toHolidayItem(ROW)))
      .toEqual({ date: '2027-03-22', name: 'Holi', kind: 'National', concurrencyStamp: 'abc' });
  });

  it('asks for the filter definitions only when told to', () => {
    expect(holidayListParams(2, 20, { year: '2027', fromDate: '2027-01-01' }, false)).toEqual({ page: 2, pageSize: 20, year: '2027', fromDate: '2027-01-01' });
    expect(holidayListParams(1, 20, {}, true)).toEqual({ page: 1, pageSize: 20, filter: true });
  });
});
