import { describe, it, expect } from 'vitest';
import { isPinNotSetMessage, isSequentialPin, newPinError, pinError } from './security-pin.util';

describe('security PIN rules', () => {
  it('accepts a 4 digit non-repeating non-sequential PIN typed twice', () => {
    expect(pinError('4812', '4812')).toBeNull();
    expect(pinError('7391', '7391', { requireCurrentPin: true, currentPin: '2584' })).toBeNull();
    expect(pinError('7391', '7391', { verifyWithOtp: true, otpCode: '654321' })).toBeNull();
  });

  it('rejects sequential PINs ascending or descending', () => {
    expect(isSequentialPin('1234')).toBe(true);
    expect(isSequentialPin('4321')).toBe(true);
    expect(isSequentialPin('0123')).toBe(true);
    expect(isSequentialPin('9876')).toBe(true);
    expect(isSequentialPin('4812')).toBe(false);
    expect(newPinError('1234')).toBe('Do not use sequential digits like 1234 or 4321.');
    expect(newPinError('9876')).toBe('Do not use sequential digits like 1234 or 4321.');
  });

  it('explains what is wrong on verification, new PIN, and confirmation', () => {
    expect(pinError('', '')).toBe('Enter a PIN.');
    expect(pinError('48a2', '48a2')).toBe('Use digits only.');
    expect(pinError('481', '481')).toBe('The PIN must be 4 digits.');
    expect(pinError('48120', '48120')).toBe('The PIN must be 4 digits.');
    expect(pinError('1111', '1111')).toBe('Do not use the same digit only.');
    expect(pinError('1234', '1234')).toBe('Do not use sequential digits like 1234 or 4321.');
    expect(pinError('4812', '4813')).toBe('The two PINs do not match.');
    expect(pinError('4812', '4812', { requireCurrentPin: true, currentPin: '' })).toBe('Enter your current PIN.');
    expect(pinError('4812', '4812', { requireCurrentPin: true, currentPin: '4812' })).toBe(
      'New PIN must be different from your current PIN.'
    );
    expect(pinError('4812', '4812', { verifyWithOtp: true, otpCode: '123' })).toBe(
      'Enter the 6-digit OTP sent for verification.'
    );
  });

  it('recognises the backend message for an account without a PIN', () => {
    expect(isPinNotSetMessage('Security PIN is not set for this account.')).toBe(true);
    expect(isPinNotSetMessage('Invalid security PIN entered.')).toBe(false);
    expect(isPinNotSetMessage(null)).toBe(false);
  });
});
