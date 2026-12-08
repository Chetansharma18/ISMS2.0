import { isHttpUrl, masterFieldError } from './master-field-validation.util';
import type { MasterFieldConfig } from './master-crud.types';

const title: MasterFieldConfig = { key: 'title', label: 'Title', type: 'text', required: true, minLength: 3, maxLength: 5 };
const link: MasterFieldConfig = { key: 'link', label: 'Link', type: 'url', maxLength: 30 };
const file: MasterFieldConfig = {
  key: 'attachment', label: 'Attachment', type: 'file', allowedExtensions: ['.pdf'], maxFileSizeMb: 1
};

describe('masterFieldError', () => {
  it('reports a missing required value only after submit', () => {
    expect(masterFieldError(title, '  ', false)).toBeNull();
    expect(masterFieldError(title, '  ', true)).toBe('Title is required');
  });

  it('checks the length while typing', () => {
    expect(masterFieldError(title, 'ab', false)).toBe('Title must be at least 3 characters');
    expect(masterFieldError(title, 'abcdef', false)).toBe('Title must be at most 5 characters');
    expect(masterFieldError(title, 'abcd', false)).toBeNull();
  });

  it('accepts only http(s) links', () => {
    expect(masterFieldError(link, 'ftp://x.org', false)).toBe('Link must be a valid http(s) link');
    expect(masterFieldError(link, 'https://x.org/a', false)).toBeNull();
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
  });

  it('checks the file extension and size', () => {
    expect(masterFieldError(file, { name: 'a.png', size: 10 }, false)).toBe('Only PDF files are allowed');
    expect(masterFieldError(file, { name: 'a.pdf', size: 2 * 1024 * 1024 }, false)).toBe('Attachment must be 1 MB or smaller');
    expect(masterFieldError(file, { name: 'a.PDF', size: 10 }, false)).toBeNull();
  });

  it('never requires a switch', () => {
    expect(masterFieldError({ key: 's', label: 'S', type: 'boolean', required: true }, false, true)).toBeNull();
  });
});
