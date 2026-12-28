import { PaymentClaimLine, PaymentClaimRequest } from '../models/scheme-payment.model';

export interface ClaimQueueSummary {
  summaryText: string;
  isMixedStatus: boolean;
}

export interface ClaimVerificationFilterState {
  search: string;
  scheme: string;
  date: string;
  status: string;
  page: number;
}

const LINE_STATUS_LABELS: Record<PaymentClaimLine['lineStatus'], string> = {
  PENDING: 'awaiting review',
  VERIFIED: 'verified',
  QUERY_RAISED: 'query raised',
  APPROVED: 'approved',
  REJECTED: 'rejected'
};

const ATTENTION_PRIORITY: Record<PaymentClaimLine['lineStatus'], number> = {
  PENDING: 1,
  QUERY_RAISED: 2,
  VERIFIED: 3,
  APPROVED: 4,
  REJECTED: 5
};

/** Summarizes per-installment statuses for mixed-status or multi-installment claim requests. */
export function summarizeClaimLines(claim: PaymentClaimRequest): ClaimQueueSummary {
  const counts = new Map<PaymentClaimLine['lineStatus'], number>();
  for (const line of claim.lines) {
    counts.set(line.lineStatus, (counts.get(line.lineStatus) ?? 0) + 1);
  }
  const parts: string[] = [];
  const order: PaymentClaimLine['lineStatus'][] = ['PENDING', 'QUERY_RAISED', 'VERIFIED', 'APPROVED', 'REJECTED'];
  for (const status of order) {
    const count = counts.get(status) ?? 0;
    if (count > 0) {
      parts.push(`${count} ${LINE_STATUS_LABELS[status]}`);
    }
  }
  return {
    summaryText: parts.join(' · '),
    isMixedStatus: counts.size > 1
  };
}

/** Distinguishes TP query responses / resubmissions from initial submissions. */
export function isTpResponseClaim(claim: PaymentClaimRequest): boolean {
  return (
    claim.claimStatus === 'RESUBMITTED' ||
    (claim.revisions?.length ?? 0) > 0 ||
    Boolean(claim.queryResponseDraft?.trim())
  );
}

/** Selects the installment line most urgently needing Auditor attention when opening a row. */
export function selectInstallmentNeedingAttention(claim: PaymentClaimRequest): PaymentClaimLine | undefined {
  if (claim.lines.length === 0) return undefined;
  return [...claim.lines].sort(
    (a, b) => (ATTENTION_PRIORITY[a.lineStatus] ?? 99) - (ATTENTION_PRIORITY[b.lineStatus] ?? 99)
  )[0];
}
