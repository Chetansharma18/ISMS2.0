import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import { FinanceSettlementPanelComponent } from './finance-settlement-panel.component';

describe('Stage 7: FinanceSettlementPanelComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [FinanceSettlementPanelComponent],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  it('groups approved lines by claim reference and records a confirmed transfer into history', () => {
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    const baseClaim = foundation.claims()[0];
    const approvedClaim = {
      ...baseClaim,
      claimId: 'claim-awaiting-1',
      claimNumber: 'CLM/FIN/001',
      claimStatus: 'APPROVED_FOR_PAYMENT' as const,
      lines: baseClaim.lines.map(l => ({ ...l, lineStatus: 'APPROVED' as const })),
      settlement: {
        settlementId: 'stl-fin-1',
        claimId: 'claim-awaiting-1',
        settlementStatus: 'NOT_STARTED' as const,
        previousReleasesCredited: 5000
      }
    };
    foundation.saveClaimWorkflowDraft(approvedClaim);

    const fixture = TestBed.createComponent(FinanceSettlementPanelComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    const found = comp.awaitingClaims().find(c => c.claimId === 'claim-awaiting-1')!;
    expect(found).toBeTruthy();
    const summary = comp.summaryFor(found);
    expect(summary.previousReleasesCredited).toBe(5000);
    expect(summary.approvedNet).toBe(Math.max(0, summary.gross - 5000 - summary.penalties));

    comp.openTransferModal(found);
    comp.paymentDate.set('2026-12-14');
    comp.transactionRef.set('UTR202612149999');
    comp.confirmTransfer();

    const settled = comp.settledClaims().find(c => c.claimId === 'claim-awaiting-1');
    expect(settled?.settlement.settlementStatus).toBe('SETTLED');
    expect(settled?.settlement.utrNumber).toBe('UTR202612149999');
    expect(settled?.settlement.lineAllocations?.length).toBe(found.lines.length);
  });

  it('supports Settled by Adjustment for approved lines fully covered by deductions', () => {
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    const baseClaim = foundation.claims()[0];
    const adjClaim = {
      ...baseClaim,
      claimId: 'claim-adj-1',
      claimNumber: 'CLM/ADJ/002',
      claimStatus: 'APPROVED_FOR_PAYMENT' as const,
      lines: [
        {
          ...baseClaim.lines[0],
          claimLineId: 'line-adj-1',
          grossAmount: 10000,
          deductionAmount: 10000,
          netPayableAmount: 0,
          lineStatus: 'APPROVED' as const
        }
      ],
      settlement: {
        settlementId: 'stl-adj-1',
        claimId: 'claim-adj-1',
        settlementStatus: 'NOT_STARTED' as const
      }
    };
    foundation.saveClaimWorkflowDraft(adjClaim);

    const fixture = TestBed.createComponent(FinanceSettlementPanelComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    const found = comp.awaitingClaims().find(c => c.claimId === 'claim-adj-1')!;
    expect(comp.summaryFor(found).eligibleForAdjustmentSettlement).toBe(true);

    comp.settleByAdjustment(found);
    const settled = comp.settledClaims().find(c => c.claimId === 'claim-adj-1');
    expect(settled?.settlement.settledByAdjustment).toBe(true);
    expect(settled?.settlement.paymentMode).toBe('ADJUSTMENT');
  });

  it('flags pending/uncertain transfers for reconciliation before retrying', () => {
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    const baseClaim = foundation.claims()[0];
    const uncertainClaim = {
      ...baseClaim,
      claimId: 'claim-uncertain-1',
      claimNumber: 'CLM/UNC/003',
      claimStatus: 'APPROVED_FOR_PAYMENT' as const,
      lines: baseClaim.lines.map(l => ({ ...l, lineStatus: 'APPROVED' as const })),
      settlement: {
        settlementId: 'stl-unc-1',
        claimId: 'claim-uncertain-1',
        settlementStatus: 'PROCESSING' as const,
        reconciliationRequired: true
      }
    };
    foundation.saveClaimWorkflowDraft(uncertainClaim);

    const fixture = TestBed.createComponent(FinanceSettlementPanelComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    const found = comp.awaitingClaims().find(c => c.claimId === 'claim-uncertain-1')!;
    expect(comp.summaryFor(found).isPendingOrUncertainTransfer).toBe(true);

    // Must reconcile before recording a new transfer
    const blocked = foundation.recordFinanceSettlement('claim-uncertain-1', {
      paymentMode: 'PFMS',
      paymentDate: '2026-12-14',
      transactionRef: 'UTR123',
      allocations: []
    });
    expect(blocked.ok).toBe(false);

    comp.openReconcileModal(found);
    comp.reconcileOutcome.set('FAILED_RETRYABLE');
    comp.reconcileNote.set('PFMS confirmed timeout; safe to retry');
    comp.confirmReconciliation();

    const afterReconcile = comp.awaitingClaims().find(c => c.claimId === 'claim-uncertain-1')!;
    expect(comp.summaryFor(afterReconcile).isPendingOrUncertainTransfer).toBe(false);
    expect(afterReconcile.settlement.settlementStatus).toBe('FAILED');
  });
});
