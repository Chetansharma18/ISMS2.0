import type { BlacklistFormField, BlacklistRecord, BlacklistSearchResult } from './blacklist.model';

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export const DEFAULT_MIN_REASON = 5;
export const DEFAULT_MAX_REASON = 1000;

/** Uppercase PAN stripped of whitespace. */
export function normalizePan(pan: string): string {
  return (pan ?? '').replace(/\s+/g, '').toUpperCase();
}

/** Matches backend `BlacklistRules.PanError`. */
export function validatePan(pan: string): string | null {
  const clean = normalizePan(pan);
  if (!clean) return 'Enter the PAN.';
  if (!PAN_REGEX.test(clean)) return 'Enter a valid PAN, e.g. ABCDE1234F.';
  return null;
}

/** Matches backend `BlacklistRules.ReasonError` with dynamic min/max bounds from form schema. */
export function validateReason(reason: string, min = DEFAULT_MIN_REASON, max = DEFAULT_MAX_REASON): string | null {
  const clean = (reason ?? '').trim();
  if (!clean) return 'Enter the reason.';
  if (clean.length < min) return `The reason must be at least ${min} characters.`;
  if (clean.length > max) return `The reason cannot exceed ${max} characters.`;
  return null;
}

/** Checks if a record can be revoked in the UI (active + BlacklistRevoke POST permission; backend enforces two-person rule for non-admins). */
export function canRevokeRecord(
  record: Pick<BlacklistRecord, 'isActive'>,
  hasRevokePermission: boolean
): { allowed: boolean; reason?: string } {
  if (!record.isActive) return { allowed: false, reason: 'Already revoked' };
  if (!hasRevokePermission) return { allowed: false, reason: 'BlacklistRevoke permission required' };
  return { allowed: true };
}

/** Resolves a read-only preview field's value from `BlacklistSearchResult` by its dynamic form schema key. */
export function previewValueForField(field: BlacklistFormField, result: BlacklistSearchResult | null): string {
  if (!result) return '-';
  const map: Record<string, string | null | undefined> = {
    ssoId: result.ssoId,
    name: result.name,
    organisationName: result.organisationName,
    address: result.address,
    aadhaar: result.aadhaar
  };
  return (map[field.key] ?? '').trim() || '-';
}

export function applicationHoldBadge(state: string): { label: string; variant: 'warning' | 'danger' | 'neutral' | 'success' } {
  switch (state) {
    case 'OnHold':
      return { label: 'On Hold', variant: 'warning' };
    case 'Closed':
      return { label: 'Closed (Refunded)', variant: 'danger' };
    case 'Draft':
      return { label: 'Draft', variant: 'neutral' };
    default:
      return { label: 'Released', variant: 'success' };
  }
}
