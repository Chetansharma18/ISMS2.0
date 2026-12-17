import type { FormField } from '../orders/order-api';
import {
  CourseFinance,
  SchemeFinance,
  clearReadOnlyModes,
  listParams,
  missingOf,
  numbered,
  removeRow,
  requestOf,
  shownFields,
  upsertRow,
  valuesOf,
  withOwnOption
} from './finance.util';

const base = {
  version: 1, versionLabel: 'v1', effectiveFrom: '2026-12-14', status: 'Draft', preparedBy: 'OFFICER.1',
  createdAt: '2026-12-14T10:00:00Z', blockers: [], concurrencyStamp: 's1', actions: {}
};
const scheme = (id: number, schemeId: number, extra: Partial<SchemeFinance> = {}): SchemeFinance =>
  ({ ...base, status: 'Current', id, schemeId, schemeName: `Scheme ${schemeId}`, budget: 100, emdAmount: 0, processFee: 0, ...extra });
const course: CourseFinance = {
  ...base, id: 5, courseId: 9, courseCode: 'AGR/Q0801', courseName: 'Course 1', hoursLabel: '120 Hrs', allowNonResidential: true,
  allowResidential: true, classFeeC: 20000, hostels: [{ residentialCategory: 'X', hostelFeeH: 5000, costPerTrainee: 25000, costPerBatch: 750000 }],
  batchSize: 30, carriedTo: [], remark: 'r'
};

describe('finance.util', () => {
  it('sends paging and only the non-empty filters', () => {
    expect(listParams(2, 20, { search: ' x ', status: '', schemeId: '4' })).toEqual({ page: 2, pageSize: 20, search: 'x', schemeId: '4' });
  });

  it('numbers rows from the page start', () => {
    expect(numbered<{ sNo?: number }>([{}, {}], 3, 20).map(r => r.sNo)).toEqual([41, 42]);
  });

  it('puts a saved version on the row of its scheme, a new scheme on top', () => {
    const rows = [scheme(1, 10), scheme(2, 11)];
    const approved = scheme(3, 11, { status: 'Approved', version: 2 });
    expect(upsertRow(rows, approved).map(r => r.id)).toEqual([1, 3]);
    expect(upsertRow(rows, scheme(4, 12)).map(r => r.id)).toEqual([4, 1, 2]);
    expect(removeRow(rows, scheme(1, 10)).map(r => r.id)).toEqual([2]);
  });

  it('builds the scheme body (budget, EMD, processing fee) with the scheme on create only', () => {
    expect(requestOf('scheme', { schemeId: '4', budget: '500', emdAmount: '50', processFee: 10, remark: ' a ' }, false))
      .toEqual({ schemeId: 4, budget: 500, emdAmount: 50, processFee: 10, remark: 'a' });
    expect(requestOf('scheme', { schemeId: '4', budget: 600, emdAmount: 0, processFee: '', remark: '' }, true))
      .toEqual({ budget: 600, emdAmount: 0, processFee: null, remark: '' });
  });

  it('turns a current Scheme Finance into form values', () => {
    expect(valuesOf(scheme(1, 7, { emdAmount: 5, processFee: 2, remark: 'r' })))
      .toEqual({ schemeId: '7', budget: 100, emdAmount: 5, processFee: 2, remark: 'r' });
  });

  it('sends hostel fees only with residential pricing and drops incomplete rows', () => {
    const values = { courseId: '9', batchSize: 25, allowNonResidential: true, allowResidential: true, classFeeC: 100,
      hostels: [{ residentialCategory: 'X', hostelFeeH: 50 }, { residentialCategory: '', hostelFeeH: 10 }, { residentialCategory: 'Y' }], remark: '' };
    expect(requestOf('course', values, false)).toEqual({
      courseId: 9, batchSize: 25, allowNonResidential: true, allowResidential: true, classFeeC: 100,
      hostels: [{ residentialCategory: 'X', hostelFeeH: 50 }], remark: ''
    });
    expect(requestOf('course', { ...values, allowResidential: false }, true)['hostels']).toEqual([]);
  });

  it('turns a saved course draft into form values', () => {
    expect(valuesOf(course)).toEqual({
      courseId: '9', batchSize: 30, allowNonResidential: true, allowResidential: true, classFeeC: 20000,
      hostels: [{ residentialCategory: 'X', hostelFeeH: 5000 }], remark: 'r'
    });
  });

  const courseFields: FormField[] = [
    { key: 'sectorId', label: 'Sector', type: 'select', options: [{ value: '1', label: 'S1' }] },
    { key: 'courseId', label: 'Course', type: 'select', required: true,
      options: [{ value: '9', label: 'C9', parent: '1' }, { value: '8', label: 'C8', parent: '2' }] },
    { key: 'allowNonResidential', label: 'NR', type: 'boolean', readOnly: true },
    { key: 'allowResidential', label: 'R', type: 'boolean' },
    { key: 'hostels', label: 'H', type: 'group' },
    { key: 'classFeeC', label: 'C', type: 'number', required: true }
  ];

  it('narrows courses to the sector and hides hostel fees without residential pricing', () => {
    const shown = shownFields('course', courseFields, { sectorId: '2', allowResidential: false }, false);
    expect(shown.find(f => f.key === 'courseId')!.options!.map(o => o.value)).toEqual(['8']);
    expect(shown.some(f => f.key === 'hostels')).toBe(false);
  });

  it('locks the course on edit and drops the sector filter', () => {
    const shown = shownFields('course', courseFields, { allowResidential: true }, true);
    expect(shown.some(f => f.key === 'sectorId')).toBe(false);
    expect(shown.find(f => f.key === 'courseId')!.readOnly).toBe(true);
  });

  it('switches off a mode Course Master has no days for', () => {
    expect(clearReadOnlyModes(courseFields, { allowNonResidential: true, allowResidential: true })).toEqual({ allowNonResidential: false, allowResidential: true });
  });

  it('lists the missing required fields', () => {
    expect(missingOf(courseFields, { courseId: '9', classFeeC: null })).toEqual(['C']);
  });

  it('adds the edited scheme to the scheme options', () => {
    const fields: FormField[] = [{ key: 'schemeId', label: 'Scheme', type: 'select', options: [{ value: '1', label: 'Other' }] }];
    expect(withOwnOption(fields, scheme(3, 7))[0].options!.map(o => o.value)).toEqual(['7', '1']);
    expect(withOwnOption(fields, null)).toBe(fields);
  });
});
