import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import { TpClaimWorkflowComponent } from './tp-claim-workflow.component';

describe('Stage 4: TpClaimWorkflowComponent', () => {
  function getScenarioBatchId(scenarioId: string): string {
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    const scenario = foundation.scenarios().find(s => s.scenarioId === scenarioId)!;
    return scenario.assignment?.batchId ?? scenario.milestones[0].batchId;
  }

  function createWithRoute(params: Record<string, string>, queryParams: Record<string, string> = {}) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TpClaimWorkflowComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap(params),
              queryParamMap: convertToParamMap(queryParams)
            }
          }
        }
      ]
    });
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    return {
      foundation,
      mount: () => {
        const fixture = TestBed.createComponent(TpClaimWorkflowComponent);
        fixture.detectChanges();
        return fixture.componentInstance;
      }
    };
  }

  beforeEach(() => {
    localStorage.clear();
  });

  it('preselects the installment automatically when only one eligible installment is available', () => {
    const batchId = getScenarioBatchId('samarth-halfway');
    const comp = createWithRoute({ batchId }).mount();

    const eligible = comp.eligibleMilestones();
    if (eligible.length === 1) {
      expect(comp.selectedRuleIds()).toEqual([eligible[0].installmentRuleId]);
    } else {
      expect(comp.selectableMilestones().length).toBeGreaterThan(0);
    }
  });

  it('supports combined claims with per-installment gross, deduction, and net rows', () => {
    const batchId = getScenarioBatchId('three-installment-combined-test');
    const comp = createWithRoute({ batchId }, { combined: 'true' }).mount();

    expect(comp.allowCombinedClaims()).toBe(true);
    expect(comp.selectedInstallments().length).toBeGreaterThan(1);
    expect(comp.breakdown().lineBreakdown.length).toBe(comp.selectedInstallments().length);
    expect(comp.breakdown().grossClaimAmount).toBeGreaterThan(0);
    expect(comp.breakdown().netPayableAmount).toBe(
      comp.breakdown().grossClaimAmount - comp.breakdown().totalDeductions
    );
  });

  it('saves drafts and preserves draft + uploaded evidence on recoverable submission failure', () => {
    const batchId = getScenarioBatchId('three-installment-combined-test');
    const comp = createWithRoute({ batchId }, { combined: 'true' }).mount();

    const firstDoc = comp.evidenceChecklist()[0];
    if (firstDoc) {
      comp.onEvidenceFileChange(firstDoc.code, {
        fileName: 'uc-certificate.pdf',
        fileSize: '120 KB',
        uploadDate: '2026-12-14',
        status: 'uploaded'
      });
    }
    comp.draftNote.set('Draft note before network retry');
    expect(comp.saveDraft()).toBe(true);

    comp.submitClaim(true);
    expect(comp.isSubmitting()).toBe(false);
    expect(comp.feedbackTone()).toBe('error');
    expect(comp.submittedClaim()).toBeNull();
    expect(comp.draftNote()).toBe('Draft note before network retry');
    if (firstDoc) {
      expect(comp.evidenceFiles()[firstDoc.code]?.fileName).toBe('uc-certificate.pdf');
    }

    comp.submitClaim(false);
    expect(comp.submittedClaim()).not.toBeNull();
    expect(comp.submittedClaim()!.claimStatus).toBe('SUBMITTED');
    expect(comp.submittedClaim()!.lines.every(l => l.lineStatus === 'PENDING')).toBe(true);
  });

  it('opens query response target and preserves earlier submission as a revision on resubmission', () => {
    const batchId = getScenarioBatchId('three-installment-combined-test');
    const ctx = createWithRoute({ batchId, claimId: 'claim-query-test-1' }, { mode: 'query' });
    const testThree = ctx.foundation.scenarios().find(s => s.scenarioId === 'three-installment-combined-test')!;
    const baseClaim = testThree.claims[0];
    ctx.foundation.saveClaimWorkflowDraft({
      ...baseClaim,
      batchId,
      claimId: 'claim-query-test-1',
      claimStatus: 'QUERY_RAISED',
      auditorQuery: {
        question: 'Please upload signed Interim UC with UDIN.',
        responseDeadlineAt: '2026-12-25',
        affectedTarget: {
          kind: 'field',
          key: 'caDetails',
          label: 'CA & UDIN Details'
        },
        raisedBy: 'Auditor 1'
      }
    });

    const comp = ctx.mount();
    expect(comp.isQueryMode()).toBe(true);
    expect(comp.queryDetails()?.question).toContain('UDIN');

    comp.jumpToQueryTarget();
    expect(comp.currentStep()).toBe(2);
    expect(comp.highlightedTargetKey()).toBe('caDetails');

    comp.updateCaField('udin', '26123456ABCDEF1234');
    comp.queryResponseDraft.set('Updated UDIN and CA firm details.');
    comp.submitClaim(false);

    expect(comp.submittedClaim()?.claimStatus).toBe('SUBMITTED');
    expect(comp.submittedClaim()?.revisions?.length).toBe(1);
  });
});
