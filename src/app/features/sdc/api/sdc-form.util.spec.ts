import { describe, expect, it } from 'vitest';
import type { SdcField } from './sdc-api.models';
import { answerOf, answersPayload, canAddFile, fileHint, isVisible, sectionsOf, spanClass } from './sdc-form.util';

const f = (fieldKey: string, fieldType: string, extra: Partial<SdcField> = {}): SdcField => ({ fieldKey, label: fieldKey, fieldType, ...extra });

describe('sdc-form.util', () => {
  describe('isVisible (same rules as the backend FormVisibility)', () => {
    it('shows a field without a condition', () => {
      expect(isVisible(null, {})).toBe(true);
      expect(isVisible('  ', {})).toBe(true);
    });

    it('compares answers ignoring case', () => {
      expect(isVisible("fireSafety == 'No'", { fireSafety: 'no' })).toBe(true);
      expect(isVisible("fireSafety == 'No'", { fireSafety: 'Yes' })).toBe(false);
      expect(isVisible("fireSafety != 'No'", { fireSafety: 'Yes' })).toBe(true);
    });

    it('reads ctx values, booleans and numbers', () => {
      expect(isVisible('ctx.hasResidential == true', {}, { hasResidential: true })).toBe(true);
      expect(isVisible('ctx.hasResidential == true', {}, { hasResidential: false })).toBe(false);
      expect(isVisible('count == 1', { count: 1.0 })).toBe(true);
    });

    it('joins with && and || (and binds tighter)', () => {
      const cond = "a == 'x' && b == 'y' || c == 'z'";
      expect(isVisible(cond, { a: 'x', b: 'y' })).toBe(true);
      expect(isVisible(cond, { a: 'x', b: 'n' })).toBe(false);
      expect(isVisible(cond, { c: 'z' })).toBe(true);
    });

    it('treats a bare name as true when it has a value', () => {
      expect(isVisible('flag', { flag: true })).toBe(true);
      expect(isVisible('flag', { flag: false })).toBe(false);
      expect(isVisible('flag', {})).toBe(false);
    });

    it('treats empty and null as the same', () => {
      expect(isVisible("hostel != ''", {})).toBe(false);
      expect(isVisible('hostel == null', { hostel: '' })).toBe(true);
    });

    it('shows a field whose condition does not parse', () => {
      expect(isVisible("a == 'x", { a: 'x' })).toBe(true);
    });
  });

  it('groups fields by section in display order', () => {
    const sections = sectionsOf([
      f('b', 'text', { sectionName: 'Location', displayOrder: 20 }),
      f('a', 'text', { sectionName: 'Centre', displayOrder: 1 }),
      f('c', 'text', { sectionName: 'Centre', displayOrder: 2 }),
      f('d', 'text', { displayOrder: 30 })
    ]);
    expect(sections.map(s => s.title)).toEqual(['Centre', 'Location', 'Details']);
    expect(sections[0].fields.map(x => x.fieldKey)).toEqual(['a', 'c']);
  });

  it('maps the Form Manager column span to the grid', () => {
    expect(spanClass(f('a', 'text', { colSpan: 12 }))).toBe('col-span-12');
    expect(spanClass(f('a', 'text', { colSpan: 6 }))).toContain('md:col-span-6');
    expect(spanClass(f('a', 'text', { colSpan: 4 }))).toContain('md:col-span-4');
    expect(spanClass(f('a', 'text', { colSpan: 3 }))).toContain('md:col-span-3');
  });

  it('sends answers in the shape of their field type, without files, headings or read-only fields', () => {
    const fields = [
      f('name', 'text'),
      f('seats', 'number'),
      f('ok', 'checkbox'),
      f('block', 'master-select'),
      f('where', 'gps'),
      f('district', 'text', { readOnly: true }),
      f('photos', 'photo'),
      f('h', 'heading'),
      f('blank', 'text')
    ];
    expect(answersPayload(fields, { name: 'Centre 1', seats: '60', ok: true, block: 12, where: { latitude: '26.9', longitude: 75.8 }, district: 'Jaipur', blank: '  ' }))
      .toEqual({ name: 'Centre 1', seats: 60, ok: true, block: '12', where: { latitude: 26.9, longitude: 75.8 }, blank: null });
    expect(answerOf(f('m', 'multiselect'), [])).toBeNull();
  });

  it('describes and limits the files of a field', () => {
    const photos = f('p', 'photo', { minFiles: 3, maxFiles: 10, validation: { allowedExtensions: '.jpg,.jpeg', maxFileSizeMb: 5 } });
    expect(fileHint(photos)).toBe('3 to 10 files · JPG · up to 5 MB');
    const one = f('d', 'file', { maxFiles: 1, validation: { allowedExtensions: '.pdf' } });
    expect(fileHint(one)).toBe('1 file · PDF');
    expect(canAddFile(one, [])).toBe(true);
    expect(canAddFile(one, [{ id: 1, fieldKey: 'd', fileName: 'a.pdf', contentType: 'application/pdf', sizeBytes: 1, uploadedAt: '', url: '' }])).toBe(false);
  });
});
