/** A security PIN is exactly 4 digits, entered in 4 boxes (the backend's minimum is 4). */
export const PIN_LENGTH = 4;
/** Verification OTP length for PIN reset. */
export const PIN_RESET_OTP_LENGTH = 6;
/** Kept for callers that show a range; both are the fixed length. */
export const PIN_MIN_LENGTH = PIN_LENGTH;
export const PIN_MAX_LENGTH = PIN_LENGTH;

export interface PinValidationOptions {
  currentPin?: string;
  requireCurrentPin?: boolean;
  otpCode?: string;
  verifyWithOtp?: boolean;
}

/** True when digits strictly increment or decrement by 1 (e.g. 1234, 0123, 4321, 9876). */
export function isSequentialPin(pin: string): boolean {
  if (pin.length < 2) return false;
  let asc = true;
  let desc = true;
  for (let i = 1; i < pin.length; i++) {
    const prev = pin.charCodeAt(i - 1);
    const curr = pin.charCodeAt(i);
    if (curr !== prev + 1) asc = false;
    if (curr !== prev - 1) desc = false;
  }
  return asc || desc;
}

/** Validates the current verification input (Current PIN or 6-digit OTP) when resetting an existing PIN. */
export function verificationError(options?: PinValidationOptions): string | null {
  if (!options) return null;
  if (options.verifyWithOtp) {
    const otp = (options.otpCode ?? '').trim();
    if (!otp) return 'Enter the verification OTP.';
    if (!/^\d+$/.test(otp)) return 'OTP must contain digits only.';
    if (otp.length !== PIN_RESET_OTP_LENGTH) return `Enter the ${PIN_RESET_OTP_LENGTH}-digit OTP sent for verification.`;
    return null;
  }
  if (options.requireCurrentPin) {
    const cur = (options.currentPin ?? '').trim();
    if (!cur) return 'Enter your current PIN.';
    if (!/^\d+$/.test(cur)) return 'Use digits only.';
    if (cur.length !== PIN_LENGTH) return `Current PIN must be ${PIN_LENGTH} digits.`;
  }
  return null;
}

/** Validates the New PIN on its own (length, digits, non-repeating, non-sequential, distinct from Current PIN). */
export function newPinError(pin: string, options?: Pick<PinValidationOptions, 'currentPin' | 'requireCurrentPin' | 'verifyWithOtp'>): string | null {
  if (!pin) return 'Enter a PIN.';
  if (!/^\d+$/.test(pin)) return 'Use digits only.';
  if (pin.length !== PIN_LENGTH) return `The PIN must be ${PIN_LENGTH} digits.`;
  if (/^(\d)\1+$/.test(pin)) return 'Do not use the same digit only.';
  if (isSequentialPin(pin)) return 'Do not use sequential digits like 1234 or 4321.';
  if (!options?.verifyWithOtp && options?.currentPin && options.currentPin.length === PIN_LENGTH && pin === options.currentPin) {
    return 'New PIN must be different from your current PIN.';
  }
  return null;
}

/** Validates New PIN + Confirm PIN (and optional verification fields), or returns null when valid. */
export function pinError(pin: string, confirm: string, options?: PinValidationOptions): string | null {
  const verifyErr = verificationError(options);
  if (verifyErr) return verifyErr;
  const newErr = newPinError(pin, options);
  if (newErr) return newErr;
  if (confirm !== pin) return 'The two PINs do not match.';
  return null;
}

/** True when the backend refused a PIN sign-in because the account has no PIN yet. */
export function isPinNotSetMessage(message: string | null | undefined): boolean {
  return !!message && /pin is not set/i.test(message);
}
