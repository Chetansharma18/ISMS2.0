import { describe, expect, it } from 'vitest';
import { formToLine, lineToForm } from './ipa.models';

describe('IPA row conversion', () => {
  it('shows ids as option values and sends them back as numbers', () => {
    const items = [
      { key: 'districtId', label: 'District', type: 'select' },
      { key: 'courseName', label: 'Course', type: 'text' },
      { key: 'cycles', label: 'Cycles', type: 'number' }
    ];
    const form = lineToForm({ districtId: 7, courseName: 'Welding', cycles: 2 } as never, items);
    expect(form).toEqual({ districtId: '7', courseName: 'Welding', cycles: 2 });
    expect(formToLine({ ...form, cycles: '3', courseCode: '' })).toEqual({ districtId: 7, courseName: 'Welding', cycles: 3, courseCode: null });
    expect(formToLine({ sectorId: 'x' })).toEqual({ sectorId: null });
  });
});
