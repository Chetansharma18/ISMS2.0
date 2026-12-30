import { describe, it, expect } from 'vitest';
import {
  compileValidationRegex,
  formatExtensionList,
  localTodayIso,
  normalizeAllowedExtensions,
  normalizeDateIso,
  validateFormFieldInput
} from './field-validation.util';

describe('field-validation.util', () => {
  it('uses customErrorMessage when a required field has only customErrorMessage configured', () => {
    const field = {
      key: 'partnerName',
      label: 'Partner Name',
      type: 'text',
      required: true,
      validation: {
        minLength: null,
        maxLength: null,
        minValue: null,
        maxValue: null,
        regexPattern: null,
        customErrorMessage: 'enater vailed partnet name',
        allowedExtensions: null,
        maxFileSizeMb: null
      }
    };

    expect(validateFormFieldInput(field, '')).toBe('enater vailed partnet name');
    expect(validateFormFieldInput(field, 'Partner Corp')).toBeUndefined();
  });

  it('validates minLength, maxLength, regexPattern and customErrorMessage on text input', () => {
    const panField = {
      key: 'organisationPan',
      label: 'Organisation PAN',
      type: 'text',
      required: true,
      validation: {
        minLength: 10,
        maxLength: 10,
        regexPattern: '^[A-Z]{5}[0-9]{4}[A-Z]$',
        customErrorMessage: 'Enter a valid PAN, e.g. ABCDE1234F.'
      }
    };

    expect(validateFormFieldInput(panField, '')).toBe('Organisation PAN is required.');
    expect(validateFormFieldInput(panField, 'abc')).toBe('Enter a valid PAN, e.g. ABCDE1234F.');
    expect(validateFormFieldInput(panField, 'abcde1234f', { transform: 'upper' })).toBeUndefined();
  });

  it('validates minValue and maxValue on numeric inputs', () => {
    const scoreField = {
      key: 'score',
      label: 'Score',
      type: 'number',
      required: false,
      validation: { minValue: 1, maxValue: 100 }
    };

    expect(validateFormFieldInput(scoreField, '')).toBeUndefined();
    expect(validateFormFieldInput(scoreField, '0')).toBe('Score must be at least 1.');
    expect(validateFormFieldInput(scoreField, '120')).toBe('Score must be at most 100.');
    expect(validateFormFieldInput(scoreField, '50')).toBeUndefined();
  });

  it('validates allowedExtensions and maxFileSizeMb for file inputs', () => {
    const fileField = {
      key: 'panCardDoc',
      label: 'Organisation PAN Card',
      type: 'file',
      required: true,
      validation: {
        allowedExtensions: '.pdf,.jpg',
        maxFileSizeMb: 2
      }
    };

    expect(validateFormFieldInput(fileField, { name: 'pan.exe', size: 1024 })).toContain('only PDF, JPG');
    expect(validateFormFieldInput(fileField, { name: 'pan.pdf', size: 3 * 1024 * 1024 })).toContain('2 MB');
    expect(validateFormFieldInput(fileField, { name: 'pan.pdf', size: 1024 })).toBeUndefined();
    expect(normalizeAllowedExtensions('.PDF, png')).toEqual(['.pdf', '.png']);
  });

  it('compiles Unicode \\p{...} regexes safely without crashing on malformed patterns', () => {
    const unicodeRe = compileValidationRegex('^[\\p{L}0-9 ]+$');
    expect(unicodeRe).not.toBeNull();
    expect(unicodeRe!.test('Abc 123')).toBe(true);
    expect(compileValidationRegex('[unclosed')).toBeNull();
  });

  it('validates date inputs strictly against calendar validity and minDate..maxDate bounds', () => {
    const today = localTodayIso();
    const dateField = { key: 'dateOfRegistration', label: 'Date of Registration', type: 'date', required: true };
    const bounds = { minDate: '1900-01-01', maxDate: today };

    expect(validateFormFieldInput(dateField, '', bounds)).toBe('Date of Registration is required.');
    expect(validateFormFieldInput(dateField, '2026-02-30', bounds)).toBe('Enter a valid date for Date of Registration.');
    expect(validateFormFieldInput(dateField, '1899-12-31', bounds)).toBe('Date of Registration must be on or after 01-01-1900.');
    expect(validateFormFieldInput(dateField, '2999-01-01', bounds)).toBe('Date of Registration cannot be in the future.');
    expect(validateFormFieldInput(dateField, '1900-01-01', bounds)).toBeUndefined();
    expect(validateFormFieldInput(dateField, today, bounds)).toBeUndefined();
    expect(normalizeDateIso('2024-02-29')).toBe('2024-02-29');
    expect(normalizeDateIso('2025-02-29')).toBeNull();
  });
});

describe('formatExtensionList', () => {
  it('adds the dot, lower-cases, drops duplicates and accepts any separator', () => {
    expect(formatExtensionList('pdf')).toBe('.pdf');
    expect(formatExtensionList('pdf, JPG;.png  .pdf ..docx')).toBe('.pdf,.jpg,.png,.docx');
    expect(formatExtensionList('  ')).toBe('');
    expect(formatExtensionList(null)).toBe('');
  });
});
