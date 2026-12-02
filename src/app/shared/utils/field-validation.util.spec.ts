import { describe, it, expect } from 'vitest';
import {
  compileValidationRegex,
  normalizeAllowedExtensions,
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
});
