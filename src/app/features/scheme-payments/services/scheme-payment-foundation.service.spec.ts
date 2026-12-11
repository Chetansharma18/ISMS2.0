import { TestBed } from '@angular/core/testing';
import { SchemePaymentFoundationService } from './scheme-payment-foundation.service';
import { calculateClaimBreakdown } from '../utils/payment-breakdown.util';
import { StorageService } from '../../../core/services/storage.service';

describe('Stage 0: SchemePaymentFoundationService', () => {
  let service: SchemePaymentFoundationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(SchemePaymentFoundationService);
  });

  it('loads all three development scenarios including the illustrative 3-installment test policy', () => {
    const scenarios = service.scenarios();
    expect(scenarios.length).toBe(3);

    const samarth = scenarios.find(s => s.scenarioId === 'samarth-halfway');
    const nariShakti = scenarios.find(s => s.scenarioId === 'nari-shakti-halfway');
    const testThree = scenarios.find(s => s.scenarioId === 'three-installment-combined-test');

    expect(samarth?.isTestData).toBe(false);
    expect(nariShakti?.isTestData).toBe(false);
    expect(testThree?.isTestData).toBe(true);
    expect(testThree?.policy.allowCombinedClaims).toBe(true);
    expect(testThree?.policy.installmentRules.length).toBe(3);
  });

  it('represents a combined claim as one request with multiple installment lines and distinct identifiers', () => {
    const combined = service.claims().find(c => c.isCombinedClaim);
    expect(combined).toBeTruthy();
    expect(combined!.lines.length).toBe(2);

    const ids = new Set([
      combined!.schemeId,
      combined!.policyVersionId,
      combined!.batchId,
      combined!.claimId,
      ...combined!.lines.map(l => l.installmentRuleId),
      ...combined!.lines.map(l => l.claimLineId)
    ]);
    expect(ids.size).toBe(8);
  });

  it('calculates consistent gross, deduction, and net payable amounts across roles', () => {
    const combined = service.claims().find(c => c.isCombinedClaim)!;
    const breakdown = calculateClaimBreakdown(combined.lines, combined.deductions);

    expect(breakdown.grossClaimAmount).toBe(350000);
    expect(breakdown.penaltyAmount).toBe(5000);
    expect(breakdown.totalDeductions).toBe(5000);
    expect(breakdown.netPayableAmount).toBe(345000);
    expect(breakdown.lineBreakdown[1].netPayableAmount).toBe(195000);
  });

  it('stores eligible installments as one resumable draft and prevents duplicate claim lines', () => {
    const storage = TestBed.inject(StorageService);
    const three = service.scenarios()[2];
    const batchId = three.assignment!.batchId;
    const selected = three.milestones.slice(0, 2);
    const ids = selected.map(m => m.installmentRuleId);
    service.scenarios.set([{
      ...three,
      policy: { ...three.policy, allowCombinedClaims: false },
      claims: [],
      milestones: selected.map(m => ({ ...m, milestoneStatus: 'ELIGIBLE', canPrepareClaim: true }))
    }]);
    try {
      expect(service.saveTpDraft(batchId, ids, 'Company 1', '')).toBe(false);
      service.scenarios.update(([scenario]) => [{ ...scenario, policy: three.policy }]);
      expect(service.saveTpDraft(batchId, ids, 'Company 1', 'Draft note')).toBe(true);
      expect(service.saveTpDraft(batchId, ids, 'Company 1', '')).toBe(false);
      const [draft] = service.getBatchPayments(batchId).claims;
      expect(draft.isCombinedClaim).toBe(true);
      expect(draft.lines.map(line => line.installmentRuleId)).toEqual(ids);
      expect(service.saveTpClaimNote(batchId, draft.claimId, 'Continue Draft', 'Updated note')).toBe(true);
      expect(service.getBatchPayments(batchId).claims[0].draftNote).toBe('Updated note');
    } finally {
      storage.removeItem('isms_tp_payment_claim_drafts');
    }
  });
});
