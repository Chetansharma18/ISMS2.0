import { SCHEME_PAYMENT_PREVIEW_SCENARIOS } from '../../../core/mock/data/scheme-payments.mock';
import { formatPaymentDate, milestoneAction, milestoneClaim, milestoneTiming } from './batch-payments.util';

describe('TP batch payment milestone actions', () => {
  const [samarth, , threeInstallments] = SCHEME_PAYMENT_PREVIEW_SCENARIOS;
  const eligible = samarth.milestones[1];
  const settled = samarth.milestones[0];
  const existingClaim = samarth.claims[0];

  it('requires a returned prepare permission, an eligible state, and available source records', () => {
    expect(milestoneAction(eligible, undefined, true)).toBe('Prepare Claim');
    expect(milestoneAction(eligible, undefined, false)).toBeNull();
    expect(milestoneAction({ ...eligible, canPrepareClaim: false }, undefined, true)).toBeNull();
    expect(milestoneAction({ ...eligible, missingSources: ['verified attendance'] }, undefined, true)).toBeNull();
    expect(milestoneAction({ ...eligible, milestoneStatus: 'EXPIRED' }, undefined, true)).toBeNull();
  });

  it('uses claim state and permissions for draft and query actions', () => {
    expect(milestoneAction(settled, existingClaim, true)).toBe('View Claim');
    const draft = { ...existingClaim, claimStatus: 'DRAFT' as const };
    const queried = { ...existingClaim, claimStatus: 'QUERY_RAISED' as const };
    expect(milestoneAction(settled, draft, true)).toBe('View Claim');
    expect(milestoneAction(settled, { ...draft, availableActions: ['SUBMIT'] }, true)).toBe('Continue Draft');
    expect(milestoneAction(settled, queried, true)).toBe('View Claim');
    expect(milestoneAction(settled, { ...queried, availableActions: ['RESUBMIT'] }, true)).toBe('Respond to Query');
  });

  it('maps both combined installment cards to the same claim and checks batch and policy identity', () => {
    const [first, second, third] = threeInstallments.milestones;
    const claims = threeInstallments.claims;
    expect(milestoneClaim(first, claims)).toBe(claims[0]);
    expect(milestoneClaim(second, claims)).toBe(claims[0]);
    expect(milestoneClaim(third, claims)).toBeUndefined();
    expect(milestoneClaim({ ...first, policyVersionId: 'different-policy' }, claims)).toBeUndefined();
    expect(milestoneClaim({ ...first, batchId: 'different-batch' }, claims)).toBeUndefined();
  });

  it('displays dates separately from eligibility and handles missing source dates', () => {
    expect(milestoneTiming(eligible)).toBe('Eligible now');
    expect(milestoneTiming({ ...eligible, milestoneStatus: 'LOCKED', eligibleFrom: '2026-12-20' })).toContain('20 Dec 2026');
    expect(formatPaymentDate('2026-12-31T23:59:59Z')).toContain('1 Jan 2027');
    expect(formatPaymentDate(null)).toBe('Date missing');
  });
});
