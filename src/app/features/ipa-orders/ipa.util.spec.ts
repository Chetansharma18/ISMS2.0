import { describe, expect, it } from 'vitest';
import type { IpaContent, IpaLine } from './ipa.models';
import { batchProblems, batchSizeLookup, clearFees, contentChanged, linesChanged, newLineForm, toContent, toContentForm, toLineForm, toLineRequest, totals } from './ipa.util';

// Row 1 of the RAJKViK Bundi IPA: residential, R.Cat Z, fees filled by the server from Finance Master.
const line: IpaLine = {
  id: 1, sortOrder: 0, districtId: 3, districtName: 'Bundi', sectorId: 5, sectorName: 'Food Processing', courseId: 7,
  courseName: 'Multi Skill Technician (Food Processing)', courseCode: 'FIC/Q9007', courseCategory: 'I', durationDays: 118, durationHours: 940,
  ojtHours: 90, hoursLabel: '940 Hrs (850+90 OJT)', minEducation: '*As per MC', residential: 'R', residentialCategory: 'Z', costC: 39856,
  costH: 26800, traineesPerBatch: 30, cycles: 1, target: 30, costPerTrainee: 66656, costPerBatch: 1999680, budget: 1999680
};

describe('ipa.util', () => {
  it('works out target and budget like the backend', () => {
    const nr = { ...toLineForm(line), residential: 'NR', residentialCategory: '', costH: 0 };
    const rows = [toLineForm(line), nr, { ...nr }, { ...nr }, { ...nr }];
    expect(totals(rows)).toEqual({ target: 150, trainees: 150, cycles: 5, costPerBatch: 6782400, budget: 6782400 });
  });

  it('never sends C, H or days: the server takes them from Finance Master', () => {
    const request = toLineRequest({ ...newLineForm(), courseName: '  ', traineesPerBatch: null, costC: 1, costH: 2, durationDays: 3 });
    expect(request.courseName).toBeNull();
    expect(request.traineesPerBatch).toBe(0);
    expect([request.costC, request.costH, request.durationDays]).toEqual([null, null, null]);
    // R.Cat only for residential.
    expect(toLineRequest({ ...toLineForm(line), residential: 'nr' }).residentialCategory).toBeNull();
    expect(toLineRequest({ ...toLineForm(line), residentialCategory: 'z' }).residentialCategory).toBe('Z');
  });

  it('a new row takes the district, sector and course of the row above, one full batch', () => {
    const above = toLineForm(line);
    const row = newLineForm(above, 30);
    expect([row.districtId, row.sectorId, row.courseId, row.traineesPerBatch, row.costC]).toEqual([3, 5, 7, 30, null]);
    clearFees(above);
    expect([above.costC, above.costH, above.durationDays]).toEqual([null, null, null]);
  });

  it('only the last row may be a short batch', () => {
    const rows = [30, 30, 30, 30, 10].map(t => ({ ...toLineForm(line), traineesPerBatch: t }));
    expect(batchProblems(rows, 30)).toEqual([]);
    rows[1].traineesPerBatch = 20;
    expect(batchProblems(rows, 30)).toEqual(["Only the last row may be a short batch (fewer trainees than its course's trainees per batch)."]);
    rows[1].traineesPerBatch = 35;
    expect(batchProblems(rows, 30)[0]).toBe("Row(s) 2 have more trainees than the course's trainees per batch.");
  });

  it("checks each row against its own course's trainees per batch", () => {
    const sizeOf = batchSizeLookup({ batchSize: 30, courseBatchSizes: { '7': 25 } });
    expect([sizeOf({ courseId: 7 }), sizeOf({ courseId: 8 }), sizeOf({ courseId: null })]).toEqual([25, 30, 30]);
    // Course 7 runs batches of 25: 25, 25, 10 is fine; 30 is above its batch size.
    const rows = [25, 25, 10].map(t => ({ ...toLineForm(line), courseId: 7, traineesPerBatch: t }));
    expect(batchProblems(rows, sizeOf)).toEqual([]);
    rows[0].traineesPerBatch = 30;
    expect(batchProblems(rows, sizeOf)).toEqual(["Row(s) 1 have more trainees than the course's trainees per batch."]);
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
