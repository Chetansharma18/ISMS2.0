import type { BadgeVariant } from '../../shared/components/table/table.types';

/** Remark limits of the Appeal Authority (backend EoiAppealService). */
export const MAX_AUTHORITY_REMARK = 1000;

const STATUS_LABELS: Record<string, string> = {
  Submitted: 'Pending decision',
  Rejected: 'Appeal rejected',
  Accepted: 'Appeal accepted',
  AwaitingResponse: 'Awaiting applicant response',
  Lapsed: 'Lapsed (no response)',
  ResponseSubmitted: 'Response submitted',
  Redecided: 'Re-decided',
  Closed: 'Closed'
};

const STATUS_VARIANTS: Record<string, BadgeVariant> = {
  Submitted: 'submitted',
  Rejected: 'danger',
  Accepted: 'success',
  AwaitingResponse: 'warning',
  Lapsed: 'neutral',
  ResponseSubmitted: 'info',
  Redecided: 'returned',
  Closed: 'neutral'
};

/** Status filter of the list: the backend's appeal statuses. */
export const APPEAL_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'All' },
  ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))
];

export function appealStatusText(status: string | null | undefined): string {
  return (status && STATUS_LABELS[status]) || status || '-';
}

export function appealStatusVariant(status: string | null | undefined): BadgeVariant {
  return (status && STATUS_VARIANTS[status]) || 'neutral';
}

/** "Approved" + "A" -> "Approved (Grade A)"; "Rejected" -> "Rejected". */
export function resultText(result: string | null | undefined, grade?: string | null): string {
  if (!result) return '-';
  return grade ? `${result} (Grade ${grade})` : result;
}

/** What happens after the authority's decision, for the detail page. */
export function nextStepText(status: string): string {
  switch (status) {
    case 'Submitted':
      return 'Review the appeal and accept or reject it. A remark is required to reject.';
    case 'Rejected':
      return 'The published result stands.';
    case 'Accepted':
      return 'The committee approver now sets a response window for the applicant.';
    case 'AwaitingResponse':
      return 'The applicant can upload the requested documents and respond within the window.';
    case 'Lapsed':
      return 'The response window ended without a response. The published result stands.';
    case 'ResponseSubmitted':
      return 'The applicant has responded. The committee approver re-decides the application.';
    case 'Redecided':
      return 'The committee approver has re-decided. A changed result goes on a supplementary order.';
    case 'Closed':
      return 'The appeal is closed.';
    default:
      return '';
  }
}

/**
 * Checks the authority's remark before sending: required to reject, at most 1000 characters.
 * Returns the error message, or '' when the remark is fine.
 */
export function authorityRemarkError(decision: 'accept' | 'reject', remark: string): string {
  const text = remark.trim();
  if (decision === 'reject' && !text) return 'A remark is required to reject an appeal.';
  if (text.length > MAX_AUTHORITY_REMARK) return `Remark cannot exceed ${MAX_AUTHORITY_REMARK} characters.`;
  return '';
}
