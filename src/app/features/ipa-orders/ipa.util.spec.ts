import { describe, expect, it } from 'vitest';
import type { IpaContent, IpaLine } from './ipa.models';
import { contentChanged, linesChanged, newLineForm, toContent, toContentForm, toLineForm, toLineRequest, totals } from './ipa.util';

const line: IpaLine = {
  id: 1, sortOrder: 0, districtId: 3, districtName: 'Jaipur', sectorId: 5, sectorName: 'Agriculture', courseId: null, courseName: 'Phad Painting',
  courseCode: 'RSLDC/HRS-001', durationDays: 139, durationHours: 1110, ojt: 'No', minEducation: 'Minimum 8th Pass', minAge: 'Minimum 15 Year',
  residential: 'NR', residentialCategory: 'NA', costC: 25530, costH: 0, toolkit: 'NA', traineesPerBatch: 30, cycles: 3, perDayHours: 6,
  target: 90, costPerTrainee: 25530, costPerBatch: 765900, budget: 2297700
};

describe('ipa.util', () => {
  it('works out target and budget like the backend', () => {
    const rows = [toLineForm(line), { ...toLineForm(line), cycles: 2, costH: 1000 }];
    expect(totals(rows)).toEqual({ target: 150, trainees: 60, cycles: 5, costPerBatch: 765900 + 26530 * 30, budget: 2297700 + 26530 * 30 * 2 });
  });

  it('sends empty texts as null and empty numbers as 0', () => {
    const request = toLineRequest({ ...newLineForm(), courseName: '  ', traineesPerBatch: null });
    expect(request.courseName).toBeNull();
    expect(request.traineesPerBatch).toBe(0);
    expect(request.costH).toBe(0);
  });

  it('a new row takes the district and sector of the row above', () => {
    const above = toLineForm(line);
    expect([newLineForm(above).districtId, newLineForm(above).sectorId]).toEqual([3, 5]);
  });

  it('sees changes to the text and the rows only', () => {
    const content = { subject: 'Sub', terms: ['a', 'b'], copyTo: [] } as unknown as IpaContent;
    const form = toContentForm(content);
    expect(contentChanged(form, content)).toBe(false);
    form.terms.push('  ');
    expect(contentChanged(form, content)).toBe(false);
    form.subject = 'Changed';
    expect(toContent(form).subject).toBe('Changed');
    expect(contentChanged(form, content)).toBe(true);
    const rows = [toLineForm(line)];
    expect(linesChanged(rows, [line])).toBe(false);
    rows[0].cycles = 4;
    expect(linesChanged(rows, [line])).toBe(true);
  });
});
