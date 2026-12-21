import type { FormField } from '../orders/order-api';
import {
  CourseFinance,
  SchemeFinance,
  clearReadOnlyModes,
  detailsOf,
  listParams,
  missingOf,
  nameOf,
  numbered,
  requestOf,
  shownFields,
  upsertRow,
  valuesOf,
  withOwnOption
} from './finance.util';

const base = { createdBy: 'OFFICER.1', createdAt: '2026-12-14T10:00:00Z', concurrencyStamp: 's1', actions: {} };
const scheme = (id: number, schemeId: number, extra: Partial<SchemeFinance> = {}): SchemeFinance => ({
  ...base, id, schemeId, schemeName: `Scheme ${schemeId}`, financialYear: '2026-27', budget: 100, emdAmount: 0, processFee: 0,
  usedByIpas: 30, remainingBudget: 70, ...extra
});
const course: CourseFinance = {
  ...base, id: 5, courseId: 9, courseCode: 'AGR/Q0801', courseName: 'Course 1', hoursLabel: '120 Hrs', allowNonResidential: true,
  allowResidential: true, classFeeC: 20000, hostels: [{ residentialCategory: 'X', hostelFeeH: 5000, costPerTrainee: 25000, costPerBatch: 750000 }],
  batchSize: 30, remark: 'r'
};

describe('finance.util', () => {
  it('sends paging and only the non-empty filters', () => {
    expect(listParams(2, 20, { search: ' x ', financialYear: '', schemeId: '4' })).toEqual({ page: 2, pageSize: 20, search: 'x', schemeId: '4' });
  });

  it('numbers rows from the page start', () => {
    expect(numbered<{ sNo?: number }>([{}, {}], 3, 20).map(r => r.sNo)).toEqual([41, 42]);
  });

  it('replaces the saved row, a new one goes on top', () => {
    const rows = [scheme(1, 10), scheme(2, 11)];
    expect(upsertRow(rows, scheme(2, 11, { budget: 500 })).map(r => [r.id, r.budget])).toEqual([[1, 100], [2, 500]]);
    expect(upsertRow(rows, scheme(4, 10, { financialYear: '2027-28' })).map(r => r.id)).toEqual([4, 1, 2]);
  });

  it('builds the scheme body with the financial year and scheme on create only', () => {
    expect(requestOf('scheme', { financialYear: '2026-27', schemeId: '4', budget: '500', emdAmount: '50', processFee: 10 }, false))
      .toEqual({ financialYear: '2026-27', schemeId: 4, emdAmount: 50, processFee: 10, budget: 500 });
    expect(requestOf('scheme', { financialYear: '2026-27', schemeId: '4', budget: 600, emdAmount: 0, processFee: '' }, true))
      .toEqual({ emdAmount: 0, processFee: null, budget: 600 });
  });

  it('turns a Scheme Finance into form values and names it with its year', () => {
    expect(valuesOf(scheme(1, 7, { emdAmount: 5, processFee: 2 })))
      .toEqual({ financialYear: '2026-27', schemeId: '7', emdAmount: 5, processFee: 2, budget: 100 });
    expect(nameOf(scheme(1, 7))).toBe('Scheme 7 (2026-27)');
    expect(detailsOf(scheme(1, 7)).find(d => d.label === 'Remaining Budget')!.value).toBe('Rs 70');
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

  it('turns a saved course fee into form values', () => {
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

  it('locks the financial year and scheme on edit', () => {
    const fields: FormField[] = [
      { key: 'financialYear', label: 'Financial Year', type: 'select', required: true },
      { key: 'schemeId', label: 'Scheme', type: 'select', required: true },
      { key: 'budget', label: 'Budget', type: 'number', required: true }
    ];
    expect(shownFields('scheme', fields, {}, true).map(f => !!f.readOnly)).toEqual([true, true, false]);
  });

  it('switches off a mode Course Master has no days for', () => {
    expect(clearReadOnlyModes(courseFields, { allowNonResidential: true, allowResidential: true })).toEqual({ allowNonResidential: false, allowResidential: true });
  });

  it('lists the missing required fields', () => {
    expect(missingOf(courseFields, { courseId: '9', classFeeC: null })).toEqual(['C']);
  });

  it('adds the edited scheme and year to the options', () => {
    const fields: FormField[] = [
      { key: 'schemeId', label: 'Scheme', type: 'select', options: [{ value: '1', label: 'Other' }] },
      { key: 'financialYear', label: 'Financial Year', type: 'select', options: [{ value: '2027-28', label: '2027-28' }] }
    ];
    const shown = withOwnOption(fields, scheme(3, 7, { financialYear: '2024-25' }));
    expect(shown[0].options!.map(o => o.value)).toEqual(['7', '1']);
    expect(shown[1].options!.map(o => o.value)).toEqual(['2024-25', '2027-28']);
    expect(withOwnOption(fields, null)).toBe(fields);
  });
});
