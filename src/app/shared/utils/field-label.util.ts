/**
 * Centralized human-readable label and value formatting helpers for popups, forms, and detail views.
 */

const EXACT_FIELD_LABELS: Record<string, string> = {
  ssoid: 'SSO ID',
  ssoId: 'SSO ID',
  userId: 'User ID',
  userid: 'User ID',
  ifscCode: 'IFSC Code',
  ifsc: 'IFSC Code',
  micrCode: 'MICR Code',
  micr: 'MICR Code',
  emdAmount: 'Bid Security Amount (₹)',
  emdamount: 'Bid Security Amount (₹)',
  processFees: 'Processing Fee',
  processingFee: 'Processing Fee',
  otrBankDetail: 'Organization Registration Form Bank Details',
  dynamicFormId: 'Dynamic Form ID',
  dynamicFormAnswers: 'Submitted Form Details',
  submittedAt: 'Submission Date & Time',
  createdAt: 'Created Date & Time',
  updatedAt: 'Last Updated',
  mandatory: 'Mandatory by Default',
  maxFileSizeMb: 'Maximum File Size (MB)',
  maxSize: 'Maximum File Size (MB)',
  allowedExtensions: 'Allowed File Types',
  panNumber: 'PAN Number',
  gstNumber: 'GSTIN',
  tanNumber: 'TAN Number',
  cinNumber: 'CIN Number',
  aadhaarNumber: 'Aadhaar Number',
  otp: 'OTP'
};

const ACRONYMS = new Set(['id', 'sso', 'ifsc', 'micr', 'otr', 'eoi', 'gst', 'gstin', 'pan', 'tan', 'cin', 'otp', 'pdf', 'mb', 'url', 'api', 'ist', 'sdc', 'tp', 'pia', 'oic', 'rsldc']);

/** Converts a technical camelCase / snake_case / PascalCase field key into a clean human-readable label. */
export function humanizeFieldLabel(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  const normalizedKey = trimmed.replace(/[\s_-]+/g, '').toLowerCase();
  for (const [k, v] of Object.entries(EXACT_FIELD_LABELS)) {
    if (k.toLowerCase() === normalizedKey) {
      return v;
    }
  }
  if (EXACT_FIELD_LABELS[trimmed]) {
    return EXACT_FIELD_LABELS[trimmed];
  }

  const spaced = trimmed
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return spaced
    .split(' ')
    .map(word => {
      const lower = word.toLowerCase();
      if (lower === 'emd') {
        return 'Bid Security';
      }
      if (ACRONYMS.has(lower)) {
        return lower.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/** Replaces user-facing "Earnest Money Deposit (EMD)" / "Earnest Money Deposit" / "EMD" labels with "Bid Security". */
export function replaceEmdLabel(text: string): string {
  if (!text) return text;
  return text
    .replace(/Earnest Money Deposit\s*\(EMD\)/gi, 'Bid Security')
    .replace(/Earnest Money Deposit/gi, 'Bid Security')
    .replace(/\bEMD\b/g, 'Bid Security');
}

/** Formats an ISO timestamp or Date in consistent IST format: `30/11/2026, 04:27 PM IST` (or `30/11/2026` for date-only strings). */
export function formatIstDateTime(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string') {
    const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (isoDay) return `${isoDay[3]}/${isoDay[2]}/${isoDay[1]}`;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(date);
    return `${formatted.replace(/\bam\b/i, 'AM').replace(/\bpm\b/i, 'PM')} IST`;
  } catch {
    return date.toLocaleString('en-GB');
  }
}

/** Formats a numeric currency value in Indian Rupees (`₹`). */
export function formatCurrencyInr(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const num = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''));
  if (!Number.isFinite(num)) return String(value);
  return `₹ ${num.toLocaleString('en-IN')}`;
}

