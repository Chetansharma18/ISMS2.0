import { describe, expect, it } from 'vitest';
import type { CourseFinance, FinanceForm } from './finance.models';
import {
  categoriesOf, courseFacts, courseFormErrors, coursePreview, dmy, dmyTime, fitModes, inr, newCourseForm, newSchemeForm, schemeFormErrors, toCourseForm,
  toCourseRequest, toSchemeRequest, validity
} from './finance.util';

/** The Course Finance form as GET /finance/courses/form?schemeId=&courseId= sends it for a course without R days. */
const form: FinanceForm = {
  title: 'Course Finance',
  fields: [
    { key: 'course', label: 'From Course Master', type: 'info', hint: 'FIC/Q9007 · Food Processing · 940 hrs (850+90 OJT) · 157 days (NR) · no R days' },
    { key: 'allowNonResidential', label: 'Non-residential (NR)', type: 'boolean', hint: 'Priced at T = C.' },
    { key: 'allowResidential', label: 'Residential (R)', type: 'boolean', readOnly: true, hint: 'Course Master has no residential days for this course.' },
    {
      key: 'hostels', label: 'Hostel fee per trainee - H (Rs)', type: 'group',
      items: [{ key: 'residentialCategory', label: 'Residential category', type: 'select', options: [{ value: 'X', label: 'R.Cat X' }, { value: 'Z', label: 'R.Cat Z' }] }]
    }
  ]
};

describe('finance.util', () => {
  it('formats amounts and dates as printed', () => {
    expect(inr(6782400)).toBe('67,82,400');
    expect(inr(null)).toBe('-');
    expect(dmy('2026-11-18')).toBe('18.11.2026');
    expect(dmyTime('2026-11-18T08:35:00')).toBe('18.11.2026 14:05');
    expect(dmyTime(null)).toBe('-');
    expect(validity('2026-04-01', '2027-07-31')).toBe('01.04.2026 - 31.07.2027');
    expect(validity('2027-08-01', null)).toBe('from 01.08.2027');
  });

  it('a Scheme Finance draft is only the scheme, its budget and a remark', () => {
    const f = newSchemeForm();
    expect(schemeFormErrors(f, true)).toEqual(['Choose the scheme.', 'Enter the budget (more than 0).']);
    f.schemeId = '9';
    f.budget = '7000000';
    f.remark = ' RAJKViK Cat-I ';
    expect(schemeFormErrors(f, true)).toEqual([]);
    expect(toSchemeRequest(f, true)).toEqual({ schemeId: 9, budget: 7000000, remark: 'RAJKViK Cat-I' });
    expect(toSchemeRequest(f, false)).toEqual({ budget: 7000000, remark: 'RAJKViK Cat-I' });
  });

  it('works out T and the batch cost of the RAJKViK Bundi course with its own trainees per batch', () => {
    const f = newCourseForm();
    Object.assign(f, { schemeId: '9', courseId: '4', classFeeC: '39856', allowResidential: true });
    const z = f.hostels.find(h => h.residentialCategory === 'Z')!;
    z.priced = true;
    z.hostelFeeH = '26800';
    expect(courseFormErrors(f, true)).toEqual([]);
    expect(coursePreview(f)).toEqual([
      { mode: 'NR', t: 39856, batch: 1195680 },
      { mode: 'R - R.Cat Z', t: 66656, batch: 1999680 }
    ]);
    const req = toCourseRequest(f, true);
    expect(req).toEqual(expect.objectContaining({ batchSize: 30, schemeId: 9, courseId: 4, hostels: [{ residentialCategory: 'Z', hostelFeeH: 26800 }] }));
    f.batchSize = '25';
    expect(coursePreview(f)[0].batch).toBe(996400);
  });

  it('needs a priced residential category with its H, and a whole batch size', () => {
    const f = newCourseForm();
    Object.assign(f, { schemeId: '9', courseId: '4', classFeeC: '100', allowResidential: true });
    expect(courseFormErrors(f, true)).toEqual(['Choose at least one residential category.']);
    f.hostels[0].priced = true;
    expect(courseFormErrors(f, true)).toEqual(['Enter the hostel fee H of R.Cat X.']);
    f.hostels[0].hostelFeeH = '500';
    f.batchSize = '0';
    expect(courseFormErrors(f, true)).toEqual(['Trainees per batch must be a whole number from 1 to 100.']);
  });

  it('reads the chosen course from the form and closes a mode Course Master has no days for', () => {
    const facts = courseFacts(form);
    expect(facts).toEqual(expect.objectContaining({ nrOpen: true, rOpen: false, info: expect.stringContaining('157 days (NR)') }));
    expect(categoriesOf(form)).toEqual(['X', 'Z']);
    expect(categoriesOf(null)).toEqual(['X', 'Y', 'Z']);
    const f = newCourseForm();
    f.allowResidential = true;
    fitModes(f, facts);
    expect([f.allowNonResidential, f.allowResidential]).toEqual([true, false]);
    // Only R is open: R is switched on.
    const r = newCourseForm();
    r.allowNonResidential = false;
    fitModes(r, { nrOpen: false, rOpen: true });
    expect([r.allowNonResidential, r.allowResidential]).toEqual([false, true]);
  });

  it('loads a saved course with its priced categories', () => {
    const saved = {
      schemeId: 9, courseId: 4, batchSize: 25, allowNonResidential: true, allowResidential: true, classFeeC: 39856, remark: null,
      hostels: [{ residentialCategory: 'Z', hostelFeeH: 26800, costPerTrainee: 66656, costPerBatch: 1666400 }]
    } as unknown as CourseFinance;
    const f = toCourseForm(saved);
    expect(f.batchSize).toBe('25');
    expect(f.hostels.map(h => [h.residentialCategory, h.priced, h.hostelFeeH])).toEqual([['X', false, ''], ['Y', false, ''], ['Z', true, '26800']]);
  });
});
