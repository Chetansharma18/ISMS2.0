import { describe, expect, it } from 'vitest';
import {
  courseFormErrors, coursePreview, dmy, inr, newCourseForm, newSchemeForm, schemeFormErrors, toCourseRequest, toSchemeRequest, validity
} from './finance.util';

describe('finance.util', () => {
  it('formats amounts and dates as printed', () => {
    expect(inr(6782400)).toBe('67,82,400');
    expect(inr(null)).toBe('-');
    expect(dmy('2026-11-18')).toBe('18.11.2026');
    expect(validity('2026-04-01', '2027-07-31')).toBe('01.04.2026 - 31.07.2027');
    expect(validity('2027-08-01', null)).toBe('from 01.08.2027');
  });

  it('checks and builds a Scheme Finance draft', () => {
    const f = newSchemeForm('2026-10-26');
    expect(schemeFormErrors(f, true)).toContain('Choose the scheme.');
    f.schemeId = '9';
    f.budget = '7000000';
    expect(schemeFormErrors(f, true)).toEqual([]);
    expect(toSchemeRequest(f, true)).toEqual(
      expect.objectContaining({ schemeId: 9, budget: 7000000, batchSize: 30, residentialCategories: 'X, Y, Z', effectiveFrom: '2026-10-26' })
    );
    expect('schemeId' in toSchemeRequest(f, false)).toBe(false);
    f.batchSize = '0';
    expect(schemeFormErrors(f, true)).toContain('Trainees per batch must be a whole number from 1 to 100.');
  });

  it('works out T and the batch cost of the RAJKViK Bundi course', () => {
    const f = newCourseForm('2026-10-26', ['X', 'Y', 'Z']);
    Object.assign(f, { schemeId: '9', courseId: '4', classFeeC: '39856', allowResidential: true });
    f.hostels.find(h => h.residentialCategory === 'Z')!.hostelFeeH = '26800';
    expect(courseFormErrors(f, true)).toEqual([]);
    expect(coursePreview(f, 30)).toEqual([
      { mode: 'NR', t: 39856, batch: 1195680 },
      { mode: 'R - Z', t: 66656, batch: 1999680 }
    ]);
    const req = toCourseRequest(f, true);
    expect(req.hostels).toEqual([{ residentialCategory: 'Z', hostelFeeH: 26800 }]);
    expect([req.allowNonResidential, req.allowResidential]).toEqual([true, true]);
  });

  it('needs a hostel fee for residential (days are in Course Master)', () => {
    const f = newCourseForm('2026-10-26', ['Z']);
    Object.assign(f, { schemeId: '9', courseId: '4', classFeeC: '100', allowResidential: true });
    expect(courseFormErrors(f, true)).toEqual(['Enter the hostel fee H of at least one residential category.']);
  });
});
