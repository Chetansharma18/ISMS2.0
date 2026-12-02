/**
 * Global form-level input-time validation matching the backend `FormFieldValidationRule` contract:
 * `{ minLength, maxLength, minValue, maxValue, regexPattern, customErrorMessage, allowedExtensions, maxFileSizeMb }`.
 *
 * Used uniformly across static and dynamic forms on input/change and pre-submit checks.
 */
export interface BackendFieldValidationRule {
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  regexPattern?: string | null;
  customErrorMessage?: string | null;
  allowedExtensions?: string | string[] | null;
  maxFileSizeMb?: number | null;
}

export interface ValidatableFormField {
  key?: string;
  label: string;
  type?: string;
  required?: boolean;
  validation?: BackendFieldValidationRule | null;
}

export interface FieldValidationOptions {
  /** Override `field.required` (e.g. conditional mandatory evaluation). */
  required?: boolean;
  /** Normalize value casing before testing regex/length rules (e.g. PAN / IFSC). */
  transform?: 'upper' | 'lower' | 'trim';
  /** Override display label in fallback error messages. */
  customLabel?: string;
  /** Override email pattern when a screen uses a domain-specific check. */
  emailPattern?: RegExp;
  /** Pre-computed allowed extensions list (overrides `field.validation.allowedExtensions`). */
  allowedExtensions?: string[];
  /** Pre-computed max file size in MB (overrides `field.validation.maxFileSizeMb`). */
  maxSizeMb?: number;
}

const DEFAULT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeAllowedExtensions(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(',');
  return items
    .map(ext => ext.trim().toLowerCase())
    .filter(Boolean)
    .map(ext => (ext.startsWith('.') ? ext : `.${ext}`));
}

export function compileValidationRegex(pattern: string | null | undefined): RegExp | null {
  const trimmed = pattern?.trim();
  if (!trimmed) return null;
  try {
    const flags = trimmed.includes('\\p{') ? 'u' : undefined;
    return new RegExp(trimmed, flags);
  } catch {
    return null;
  }
}

export function hasFormatConstraints(rule: BackendFieldValidationRule | null | undefined): boolean {
  if (!rule) return false;
  return (
    rule.minLength != null ||
    rule.maxLength != null ||
    rule.minValue != null ||
    rule.maxValue != null ||
    !!rule.regexPattern?.trim() ||
    normalizeAllowedExtensions(rule.allowedExtensions).length > 0 ||
    (rule.maxFileSizeMb != null && rule.maxFileSizeMb > 0)
  );
}

function isBlankValue(value: unknown, fieldType?: string): boolean {
  if (value === null || value === undefined || value === false) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (fieldType === 'file' && typeof value === 'object') {
    const fileObj = value as { name?: string; fileName?: string };
    return !fileObj.name && !fileObj.fileName;
  }
  return false;
}

function validateFileInput(
  label: string,
  value: unknown,
  allowed: string[],
  maxMb: number | undefined,
  customMessage: string | undefined
): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const fileLike = value as { name?: string; fileName?: string; size?: number | string; sizeBytes?: number };
  const fileName = (fileLike.name || fileLike.fileName || '').trim();
  if (!fileName) return undefined;

  if (allowed.length > 0) {
    const dot = fileName.lastIndexOf('.');
    const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
    if (!ext || !allowed.includes(ext)) {
      const displayExts = allowed.map(e => e.replace(/^\./, '').toUpperCase()).join(', ');
      return customMessage ?? `${label}: only ${displayExts} files are allowed.`;
    }
  }

  if (maxMb && maxMb > 0) {
    const bytes = typeof fileLike.sizeBytes === 'number'
      ? fileLike.sizeBytes
      : typeof fileLike.size === 'number'
        ? fileLike.size
        : undefined;
    if (bytes !== undefined && bytes > maxMb * 1024 * 1024) {
      return customMessage ?? `${label} must be ${maxMb} MB or smaller.`;
    }
  }

  return undefined;
}

/**
 * Validates one field value at input time or submit time against backend `FormFieldValidationRule` metadata.
 * Returns `undefined` when valid.
 */
export function validateFormFieldInput(
  field: ValidatableFormField,
  value: unknown,
  options: FieldValidationOptions = {}
): string | undefined {
  const label = options.customLabel ?? field.label;
  const type = (field.type ?? 'text').toLowerCase();
  const rule = field.validation ?? {};
  const customMessage = rule.customErrorMessage?.trim() || undefined;
  const required = options.required ?? !!field.required;

  if (isBlankValue(value, type)) {
    if (!required) return undefined;
    // When only customErrorMessage is configured (no separate length/regex rule), show it on blank required input too.
    if (!hasFormatConstraints(rule) && customMessage) {
      return customMessage;
    }
    return type === 'file' ? `Please upload ${label}.` : `${label} is required.`;
  }

  if (type === 'file') {
    const allowed = options.allowedExtensions ?? normalizeAllowedExtensions(rule.allowedExtensions);
    const maxMb = options.maxSizeMb ?? (rule.maxFileSizeMb ?? undefined);
    return validateFileInput(label, value, allowed, maxMb, customMessage);
  }

  if (Array.isArray(value) || typeof value === 'boolean') {
    return undefined;
  }

  let text = String(value).trim();
  if (options.transform === 'upper') text = text.toUpperCase();
  else if (options.transform === 'lower') text = text.toLowerCase();

  if (type === 'number' || type === 'currency') {
    const cleanNumText = type === 'currency' ? text.replace(/[₹,\s]/g, '') : text;
    const numeric = Number(cleanNumText);
    if (!Number.isFinite(numeric)) {
      return customMessage ?? `${label} must be a number.`;
    }
    if (rule.minValue != null && numeric < rule.minValue) {
      return customMessage ?? `${label} must be at least ${rule.minValue}.`;
    }
    if (rule.maxValue != null && numeric > rule.maxValue) {
      return customMessage ?? `${label} must be at most ${rule.maxValue}.`;
    }
  } else {
    if (type === 'email') {
      const emailRe = options.emailPattern ?? DEFAULT_EMAIL_RE;
      if (!emailRe.test(text)) {
        return customMessage ?? `Enter a valid e-mail address for ${label}.`;
      }
    }
    if (rule.minLength != null && text.length < rule.minLength) {
      return customMessage ?? `${label} must have at least ${rule.minLength} characters.`;
    }
    if (rule.maxLength != null && text.length > rule.maxLength) {
      return customMessage ?? `${label} must have at most ${rule.maxLength} characters.`;
    }
  }

  if (rule.regexPattern) {
    const re = compileValidationRegex(rule.regexPattern);
    if (re && !re.test(text)) {
      return customMessage ?? `${label} is not in the expected format.`;
    }
  }

  return undefined;
}
