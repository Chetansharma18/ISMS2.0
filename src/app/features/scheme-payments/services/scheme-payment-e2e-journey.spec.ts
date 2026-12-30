import { TestBed } from '@angular/core/testing';
import { SchemePaymentFoundationService } from './scheme-payment-foundation.service';
import { PaymentClaimRequest, SchemePaymentPolicyVersion } from '../models/scheme-payment.model';
import { isTpResponseClaim } from '../utils/claim-verification.util';

describe('Stage 8: Connected Multi-Role Journey & Financial Reconciliation', () => {
  let service: SchemePaymentFoundationService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(SchemePaymentFoundationService);
  });

  it('pins existing batches to their policy version when a newer version is published', () => {
    const samarthV1 = service.policies().find(p => p.schemeCode === 'SAMARTH')!;
    const pinnedBatchId = service.scenarios().find(s => s.policy.policyVersionId === samarthV1.policyVersionId)!.assignment!.batchId;

    const samarthV2: SchemePaymentPolicyVersion = {
      ...samarthV1,
      policyVersionId: 'POL-SAM-2026-V2',
      versionNumber: 2,
      effectiveFrom: '2026-07-01',
      status: 'DRAFT'
    };
    const publishedV2 = service.publishPolicy(samarthV2);
    expect(publishedV2.status).toBe('ACTIVE');

    // Pinned batch retains original v1 schedule
    const olderBatch = service.getBatchPayments(pinnedBatchId, samarthV1.policyVersionId);
    expect(olderBatch.policy?.policyVersionId).toBe(samarthV1.policyVersionId);

    // Eligible new batch assigned to v2 receives v2
    const newerBatch = service.getBatchPayments('NEW-BATCH-V2', publishedV2.policyVersionId);
    expect(newerBatch.policy?.policyVersionId).toBe('POL-SAM-2026-V2');
  });

  it('executes connected Super Admin -> TP -> Auditor -> TP Query -> Auditor Approval -> Finance -> TP History journey', () => {
    const scenario = service.scenarios().find(s => s.scenarioId === 'three-installment-combined-test')!;
    const batchId = scenario.assignment!.batchId;
    const baseClaim = scenario.claims[0];
    const line1 = baseClaim.lines[0];

    const initialClaim: PaymentClaimRequest = {
      ...baseClaim,
      claimId: 'CLM-E2E-001',
      claimNumber: 'CLM/E2E/2026/001',
      batchId,
      claimStatus: 'DRAFT',
      lines: [{ ...line1, claimId: 'CLM-E2E-001', claimLineId: 'LINE-E2E-1', lineStatus: 'PENDING' }],
      deductions: [],
      revisions: [],
      submittedAt: null
    };

    // 1. TP submits claim
    const submitRes = service.submitClaimWorkflow(initialClaim);
    expect(submitRes.ok).toBe(true);
    if (!submitRes.ok) return;
    const firstSubmittedAt = submitRes.claim.submittedAt!;
    expect(firstSubmittedAt).toBeTruthy();

    // 2. Auditor raises query on LINE-E2E-1
    const queryRes = service.raiseAuditorQueryForLine('CLM-E2E-001', 'LINE-E2E-1', {
      targetKind: 'field',
      targetKey: 'caDetails',
      targetLabel: 'CA & UDIN Details',
      message: 'Provide valid UDIN.'
    });
    expect(queryRes.ok).toBe(true);

    // 3. TP responds to query -> preserves firstSubmittedAt and creates revision #1
    const queriedClaim = service.getClaimById('CLM-E2E-001')!;
    const resubRes = service.submitClaimWorkflow({
      ...queriedClaim,
      queryResponseDraft: 'Updated UDIN 26123456ABCDEF1234'
    });
    expect(resubRes.ok).toBe(true);
    if (!resubRes.ok) return;
    expect(resubRes.claim.submittedAt).toBe(firstSubmittedAt);
    expect(resubRes.claim.revisions?.length).toBe(1);
    expect(isTpResponseClaim(resubRes.claim)).toBe(true);

    // 4. Auditor adds penalty and approves LINE-E2E-1
    const penRes = service.addAuditorPenaltyForLine('CLM-E2E-001', 'LINE-E2E-1', {
      category: 'PENALTY',
      mode: 'FIXED',
      calculationBase: 'GROSS_INSTALLMENT',
      value: 1000,
      reason: 'Minor delay'
    });
    expect(penRes.ok).toBe(true);

    const appRes = service.approveLineForPayment('CLM-E2E-001', 'LINE-E2E-1');
    expect(appRes.ok).toBe(true);

    // 5. Finance sees claim in awaiting settlement and records transfer
    expect(service.getAwaitingSettlementClaims().some(c => c.claimId === 'CLM-E2E-001')).toBe(true);
    const approvedClaim = service.getClaimById('CLM-E2E-001')!;
    const expectedNet = service.computeClaimSettlementSummary(approvedClaim).approvedNet;

    const finRes = service.recordFinanceSettlement('CLM-E2E-001', {
      paymentMode: 'PFMS',
      paymentDate: '2026-12-16',
      transactionRef: 'UTR202612160001',
      allocations: [
        {
          claimLineId: 'LINE-E2E-1',
          installmentTitle: line1.installmentTitle,
          allocatedAmount: expectedNet
        }
      ]
    });
    expect(finRes.ok).toBe(true);

    // 6. Traceable in Finance History and TP's Claim View
    const historyMatch = service.getSchemeSettlementHistory().find(c => c.claimId === 'CLM-E2E-001')!;
    const tpMatch = service.getClaimById('CLM-E2E-001')!;
    expect(historyMatch.settlement.utrNumber).toBe('UTR202612160001');
    expect(tpMatch.settlement.utrNumber).toBe('UTR202612160001');
    expect(tpMatch.settlement.settledAmount).toBe(expectedNet);
  });

  it('reconciles the illustrative ₹96,000 - ₹50,000 prior release - ₹2,000 deduction = ₹44,000 net transfer', () => {
    const baseClaim = service.claims()[0];
    const illustrativeClaim: PaymentClaimRequest = {
      ...baseClaim,
      claimId: 'CLM-RECON-96K',
      claimNumber: 'CLM/RECON/96000',
      claimStatus: 'APPROVED_FOR_PAYMENT',
      lines: [
        {
          ...baseClaim.lines[0],
          claimId: 'CLM-RECON-96K',
          claimLineId: 'LINE-RECON-1',
          grossAmount: 96000,
          deductionAmount: 2000,
          netPayableAmount: 94000,
          lineStatus: 'APPROVED'
        }
      ],
      deductions: [
        {
          deductionId: 'DED-RECON-1',
          claimId: 'CLM-RECON-96K',
          claimLineId: 'LINE-RECON-1',
          category: 'PENALTY',
          reason: 'Authorized audit deduction',
          amount: 2000,
          addedByRole: 'AUDITOR',
          addedAt: '2026-12-16T10:00:00Z'
        }
      ],
      settlement: {
        settlementId: 'STL-RECON-1',
        claimId: 'CLM-RECON-96K',
        settlementStatus: 'NOT_STARTED',
        previousReleasesCredited: 50000
      }
    };
    service.saveClaimWorkflowDraft(illustrativeClaim);

    const summary = service.computeClaimSettlementSummary(service.getClaimById('CLM-RECON-96K')!);
    expect(summary.gross).toBe(96000);
    expect(summary.previousReleasesCredited).toBe(50000);
    expect(summary.balanceBeforeDeduction).toBe(46000);
    expect(summary.penalties).toBe(2000);
    expect(summary.approvedNet).toBe(44000);
  });
});
