import { BatchPaymentMilestone, PaymentClaimRequest } from '../models/scheme-payment.model';

export type MilestoneAction = 'Prepare Claim' | 'Continue Draft' | 'View Claim' | 'Respond to Query';

export function milestoneClaim(
  milestone: BatchPaymentMilestone,
  claims: readonly PaymentClaimRequest[]
): PaymentClaimRequest | undefined {
  return claims.find(claim =>
    claim.batchId === milestone.batchId &&
    claim.policyVersionId === milestone.policyVersionId &&
    claim.lines.some(line => line.installmentRuleId === milestone.installmentRuleId)
  );
}

export function milestoneAction(
  milestone: BatchPaymentMilestone,
  claim: PaymentClaimRequest | undefined,
  canPrepare: boolean
): MilestoneAction | null {
  if (claim?.claimStatus === 'DRAFT' && claim.availableActions.includes('SUBMIT')) return 'Continue Draft';
  if (claim?.claimStatus === 'QUERY_RAISED' && claim.availableActions.includes('RESUBMIT')) return 'Respond to Query';
  if (claim) return 'View Claim';
  return canPrepare && milestone.canPrepareClaim === true && milestone.eligible &&
    milestone.milestoneStatus === 'ELIGIBLE' && !milestone.missingSources?.length &&
    !milestone.conditions?.some(condition => condition.status === 'MISSING_SOURCE')
    ? 'Prepare Claim'
    : null;
}

export function milestoneTiming(milestone: BatchPaymentMilestone): string {
  switch (milestone.milestoneStatus) {
    case 'ELIGIBLE':
      return milestone.eligibleFrom ? formatPaymentDate(milestone.eligibleFrom) : 'Eligible now';
    case 'LOCKED':
      return milestone.eligibleFrom ? formatPaymentDate(milestone.eligibleFrom) : 'When the eligibility conditions are met';
    case 'CLAIMED':
      return 'Claim already raised';
    case 'SETTLED':
      return 'Claim already settled';
    case 'EXPIRED':
      return 'Claim window closed';
  }
}

const paymentDate = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeZone: 'Asia/Kolkata'
});
const paymentDateTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata'
});

export function formatPaymentDate(value: string | null | undefined): string {
  if (!value) return 'Date missing';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date missing';
  return value.includes('T') ? paymentDateTime.format(date) + ' IST' : paymentDate.format(date);
}
