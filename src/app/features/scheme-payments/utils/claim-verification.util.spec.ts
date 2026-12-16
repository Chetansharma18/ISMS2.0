import { PaymentClaimRequest } from '../models/scheme-payment.model';
import {
  isTpResponseClaim,
  selectInstallmentNeedingAttention,
  summarizeClaimLines
} from './claim-verification.util';

function makeClaim(overrides: Partial<PaymentClaimRequest> = {}): PaymentClaimRequest {
  return {
    claimId: 'claim-1',
    claimNumber: 'CLM/2026/001',
    schemeId: 'scheme-1',
    schemeName: 'SAMARTH Skill Training Scheme',
    schemeCategory: 'Samarth',
    policyVersionId: 'pol-1',
    batchId: 'batch-1',
    batchCode: 'BATCH-001',
    tpId: 'tp-1',
    tpName: 'Rajasthan Skill Partner',
    isCombinedClaim: true,
    lines: [
      {
        claimLineId: 'line-1',
        claimId: 'claim-1',
        installmentRuleId: 'rule-1',
        installmentCode: 'INST_1',
        installmentTitle: '1st Installment',
        sequence: 1,
        percentage: 30,
        grossAmount: 30000,
        deductionAmount: 0,
        netPayableAmount: 30000,
        lineStatus: 'PENDING'
      },
      {
        claimLineId: 'line-2',
        claimId: 'claim-1',
        installmentRuleId: 'rule-2',
        installmentCode: 'INST_2',
        installmentTitle: '2nd Installment',
        sequence: 2,
        percentage: 40,
        grossAmount: 40000,
        deductionAmount: 0,
        netPayableAmount: 40000,
        lineStatus: 'QUERY_RAISED'
      }
    ],
    deductions: [],
    breakdown: {
      currency: 'INR',
      grossClaimAmount: 70000,
      penaltyAmount: 0,
      tdsAmount: 0,
      recoveryAmount: 0,
      adjustmentAmount: 0,
      totalDeductions: 0,
      netPayableAmount: 70000,
      lineBreakdown: []
    },
    documents: [],
    claimStatus: 'SUBMITTED',
    settlement: {
      settlementId: 'stl-1',
      claimId: 'claim-1',
      settlementStatus: 'NOT_STARTED'
    },
    availableActions: ['RAISE_QUERY', 'APPROVE_FOR_PAYMENT'],
    eligibilityReasons: [],
    submittedAt: '2026-12-10T10:00:00.000Z',
    ...overrides
  };
}

describe('Stage 5: claim-verification.util', () => {
  it('summarizes mixed-status requests cleanly', () => {
    const claim = makeClaim();
    const summary = summarizeClaimLines(claim);
    expect(summary.isMixedStatus).toBe(true);
    expect(summary.summaryText).toBe('1 awaiting review · 1 query raised');
  });

  it('distinguishes new submissions from TP responses', () => {
    expect(isTpResponseClaim(makeClaim({ claimStatus: 'SUBMITTED', revisions: [] }))).toBe(false);
    expect(isTpResponseClaim(makeClaim({ claimStatus: 'RESUBMITTED' }))).toBe(true);
    expect(
      isTpResponseClaim(
        makeClaim({
          claimStatus: 'SUBMITTED',
          revisions: [{ revisionNo: 1, savedAt: '2026-12-09', documents: [], lines: [] }]
        })
      )
    ).toBe(true);
  });

  it('selects the installment needing attention when opening a row', () => {
    const mixed = makeClaim({
      lines: [
        {
          claimLineId: 'line-approved',
          claimId: 'claim-1',
          installmentRuleId: 'rule-1',
          installmentCode: 'INST_1',
          installmentTitle: '1st Installment',
          sequence: 1,
          percentage: 30,
          grossAmount: 30000,
          deductionAmount: 0,
          netPayableAmount: 30000,
          lineStatus: 'APPROVED'
        },
        {
          claimLineId: 'line-pending',
          claimId: 'claim-1',
          installmentRuleId: 'rule-2',
          installmentCode: 'INST_2',
          installmentTitle: '2nd Installment',
          sequence: 2,
          percentage: 40,
          grossAmount: 40000,
          deductionAmount: 0,
          netPayableAmount: 40000,
          lineStatus: 'PENDING'
        }
      ]
    });
    expect(selectInstallmentNeedingAttention(mixed)?.claimLineId).toBe('line-pending');
  });
});
