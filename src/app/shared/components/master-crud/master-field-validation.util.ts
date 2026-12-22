import type { MasterFieldConfig } from './master-crud.types';

/** True when the field holds nothing (blank text, empty list, no file). A switch is never empty. */
export function isEmptyFieldValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'boolean' || typeof value === 'number') return false;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof File !== 'undefined' && value instanceof File) return false;
  return !String(value).trim();
}

/** An absolute http(s) address. */
export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname;
  } catch {
    return false;
  }
}

function fileError(field: MasterFieldConfig, file: { name: string; size: number }): string | null {
  const allowed = (field.allowedExtensions ?? []).map(e => e.trim().toLowerCase()).filter(Boolean);
  const dot = file.name.lastIndexOf('.');
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (allowed.length > 0 && !allowed.includes(ext)) {
    return `Only ${allowed.map(e => e.replace(/^\./, '').toUpperCase()).join(', ')} files are allowed`;
  }
  if (file.size === 0) return 'The selected file is empty';
  if (field.maxFileSizeMb && file.size > field.maxFileSizeMb * 1024 * 1024) {
    return `${field.label} must be ${field.maxFileSizeMb} MB or smaller`;
  }
  return null;
}

/**
 * The first rule the value breaks, or null. `required` is checked only once the form was submitted (an empty field
 * is not an error while typing); the length, number, address and file rules apply as soon as there is a value.
 */
export function masterFieldError(field: MasterFieldConfig, value: unknown, submitted: boolean): string | null {
  if (isEmptyFieldValue(value)) {
    return submitted && field.required && field.type !== 'boolean' ? `${field.label} is required` : null;
  }

  if (field.type === 'file') {
    const file = value as { name?: unknown; size?: unknown };
    return typeof file.name === 'string' && typeof file.size === 'number'
      ? fileError(field, { name: file.name, size: file.size })
      : null;
  }

  if (field.type === 'number') {
    const n = Number(value);
    if (!Number.isFinite(n)) return `${field.label} must be a number`;
    if (field.min !== undefined && n < field.min) return `${field.label} must be at least ${field.min}`;
    return null;
  }

  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (field.minLength && text.length < field.minLength) {
    return `${field.label} must be at least ${field.minLength} characters`;
  }
  if (field.maxLength && text.length > field.maxLength) {
    return `${field.label} must be at most ${field.maxLength} characters`;
  }
  if (field.type === 'url' && !isHttpUrl(text)) return `${field.label} must be a valid http(s) link`;
  return null;
}
