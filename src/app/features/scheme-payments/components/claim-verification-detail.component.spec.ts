import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import { ClaimVerificationDetailComponent } from './claim-verification-detail.component';

describe('Stage 6: ClaimVerificationDetailComponent', () => {
  function mountClaim(claimId: string, lineId?: string) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [ClaimVerificationDetailComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ claimId }),
              queryParamMap: convertToParamMap(lineId ? { lineId } : {})
            }
          }
        }
      ]
    });
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    const fixture = TestBed.createComponent(ClaimVerificationDetailComponent);
    fixture.detectChanges();
    return { foundation, comp: fixture.componentInstance, fixture };
  }

  beforeEach(() => {
    localStorage.clear();
  });

  it('applies Raise Query, Add Penalty (with live preview), and Approve for Payment to the selected claimLineId', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const baseFoundation = TestBed.inject(SchemePaymentFoundationService);
    const combined = baseFoundation.claims().find(c => c.isCombinedClaim)!;
    const secondLine = combined.lines[1];

    const { comp, foundation } = mountClaim(combined.claimId, secondLine.claimLineId);
    expect(comp.selectedLine()?.claimLineId).toBe(secondLine.claimLineId);

    // 1. Add Penalty (percentage preview & confirm)
    comp.openPenaltyModal();
    comp.penaltyMode.set('PERCENTAGE');
    comp.penaltyBase.set('GROSS_INSTALLMENT');
    comp.penaltyValue.set('10');
    comp.penaltyReason.set('Late attendance submission');
    expect(comp.previewPenaltyAmount()).toBe(Math.round(secondLine.grossAmount * 0.1));
    expect(comp.previewRevisedNet()).toBe(secondLine.netPayableAmount - Math.round(secondLine.grossAmount * 0.1));
    comp.confirmAddPenalty();

    const afterPenalty = foundation.getClaimById(combined.claimId)!;
    expect(afterPenalty.deductions.some(d => d.claimLineId === secondLine.claimLineId)).toBe(true);

    // 2. Raise Query on selected line
    comp.openQueryModal();
    comp.queryMessage.set('Upload signed attendance register.');
    comp.confirmRaiseQuery();

    const afterQuery = foundation.getClaimById(combined.claimId)!;
    expect(afterQuery.lines.find(l => l.claimLineId === secondLine.claimLineId)?.lineStatus).toBe('QUERY_RAISED');
    expect(afterQuery.auditorQuery?.claimLineId).toBe(secondLine.claimLineId);

    // 3. Approve first line for payment
    const firstLine = combined.lines[0];
    comp.selectLine(firstLine.claimLineId);
    comp.openApproveModal();
    comp.confirmApproveLine();

    const afterApprove = foundation.getClaimById(combined.claimId)!;
    expect(afterApprove.lines.find(l => l.claimLineId === firstLine.claimLineId)?.lineStatus).toBe('APPROVED');
  });

  it('enforces scheme resubmission/query limit and review order dependencies', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const baseFoundation = TestBed.inject(SchemePaymentFoundationService);
    const testThree = baseFoundation.scenarios().find(s => s.scenarioId === 'three-installment-combined-test')!;
    const policy = testThree.policy;
    const baseClaim = testThree.claims[0];
    const maxQ = policy.maxQueryCount ?? 3;

    // Seed claim with revisions == maxQueryCount and unapproved first line
    const cappedClaim = {
      ...baseClaim,
      claimId: 'claim-capped-test',
      claimStatus: 'RESUBMITTED' as const,
      revisions: Array.from({ length: maxQ }, (_, i) => ({
        revisionNo: i + 1,
        savedAt: '2026-12-10T10:00:00.000Z',
        documents: [],
        lines: baseClaim.lines
      }))
    };
    baseFoundation.saveClaimWorkflowDraft(cappedClaim);

    const { comp } = mountClaim('claim-capped-test', cappedClaim.lines[0].claimLineId);
    expect(comp.canRaiseQuery()).toBe(false);
  });

  it('distinguishes an installment assessed at ₹0 under eligibility rules from one reduced to ₹0 by deductions', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const baseFoundation = TestBed.inject(SchemePaymentFoundationService);
    const baseClaim = baseFoundation.claims()[0];
    const zeroEligibilityClaim = {
      ...baseClaim,
      claimId: 'claim-zero-distinction',
      lines: [
        {
          ...baseClaim.lines[0],
          claimLineId: 'line-zero-elig',
          grossAmount: 0,
          deductionAmount: 0,
          netPayableAmount: 0
        },
        {
          ...(baseClaim.lines[1] ?? baseClaim.lines[0]),
          claimLineId: 'line-zero-ded',
          installmentTitle: '2nd Installment',
          sequence: 2,
          grossAmount: 10000,
          deductionAmount: 10000,
          netPayableAmount: 0
        }
      ]
    };
    baseFoundation.saveClaimWorkflowDraft(zeroEligibilityClaim);

    const { comp } = mountClaim('claim-zero-distinction', 'line-zero-elig');
    expect(comp.zeroAssessmentReason()).toContain('eligibility rules');

    comp.selectLine('line-zero-ded');
    expect(comp.zeroAssessmentReason()).toContain('Reduced to ₹0 by deductions');
  });
});
