import { describe, it, expect } from 'vitest';
import {
  applicationHoldBadge,
  canRevokeRecord,
  normalizePan,
  validatePan,
  validateReason
} from './blacklist.util';

describe('blacklist.util', () => {
  it('normalizes and validates PAN format', () => {
    expect(normalizePan(' aabcc 1234k ')).toBe('AABCC1234K');
    expect(validatePan('')).toBe('Enter the PAN.');
    expect(validatePan('12345')).toContain('valid PAN');
    expect(validatePan('aabcc1234k')).toBeNull();
  });

  it('validates reason length dynamically', () => {
    expect(validateReason('')).toBe('Enter the reason.');
    expect(validateReason('abc', 5, 1000)).toContain('at least 5');
    expect(validateReason('Valid reason for blacklisting', 5, 1000)).toBeNull();
  });

  it('checks active state and permission for revoke eligibility', () => {
    expect(canRevokeRecord({ isActive: false }, true).allowed).toBe(false);
    expect(canRevokeRecord({ isActive: true }, false).allowed).toBe(false);
    expect(canRevokeRecord({ isActive: true }, true).allowed).toBe(true);
  });

  it('maps application hold state badges', () => {
    expect(applicationHoldBadge('OnHold').label).toBe('On Hold');
    expect(applicationHoldBadge('Closed').variant).toBe('danger');
    expect(applicationHoldBadge('None').label).toBe('Released');
  });
});
