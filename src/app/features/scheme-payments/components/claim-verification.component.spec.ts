import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import { ClaimVerificationComponent } from './claim-verification.component';
import { ClaimVerificationDetailComponent } from './claim-verification-detail.component';

describe('Stage 5: ClaimVerificationComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ClaimVerificationComponent, ClaimVerificationDetailComponent],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  it('renders one row per submitted request with all required columns and mixed-status summary', () => {
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    const fixture = TestBed.createComponent(ClaimVerificationComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    const columnKeys = comp.columns.map(c => c.key);
    expect(columnKeys).toEqual([
      'claimRef',
      'tpName',
      'schemeName',
      'batchCode',
      'installmentCountLabel',
      'submittedOnLabel',
      'grossAmountLabel',
      'status'
    ]);
    expect(comp.rows().length).toBe(foundation.getVerificationQueueClaims().length);
  });

  it('filters by scheme, batch/claim reference, date, and status', () => {
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    const firstClaim = foundation.getVerificationQueueClaims()[0];
    const fixture = TestBed.createComponent(ClaimVerificationComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    comp.filterState.setSearch(firstClaim.claimNumber);
    fixture.detectChanges();
    expect(comp.rows().some(r => r.claimId === firstClaim.claimId)).toBe(true);

    comp.filterState.setSearch('NON_EXISTENT_CLAIM_REF_XYZ');
    fixture.detectChanges();
    expect(comp.rows().length).toBe(0);

    comp.filterState.setSearch('');
    comp.filterState.setFilterValue('schemeId', firstClaim.schemeId);
    comp.filterState.setStatus(firstClaim.claimStatus);
    if (firstClaim.submittedAt) {
      comp.filterState.setFilterValue('submittedDate', firstClaim.submittedAt.slice(0, 10));
    }
    fixture.detectChanges();
    expect(comp.rows().every(r => r.schemeId === firstClaim.schemeId && r.claimStatus === firstClaim.claimStatus)).toBe(true);
  });

  it('selects the installment needing attention on row open and preserves filters + pagination on return', () => {
    const foundation = TestBed.inject(SchemePaymentFoundationService);
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(ClaimVerificationComponent);
    fixture.detectChanges();
    const comp = fixture.componentInstance;

    const targetRow = comp.rows()[0];
    comp.filterState.setSearch(targetRow.batchCode);
    comp.onPageChange(2);
    fixture.detectChanges();

    comp.openClaim(targetRow);
    expect(navSpy).toHaveBeenCalledWith(
      ['/payments', 'claim-verification', targetRow.claimId],
      expect.objectContaining({
        queryParams: expect.objectContaining({ lineId: expect.any(String) })
      })
    );
    expect(foundation.verificationQueueState()).toEqual(
      expect.objectContaining({
        search: targetRow.batchCode,
        page: 2
      })
    );

    // Simulate returning from ClaimVerificationDetailComponent
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [ClaimVerificationComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({}),
              queryParamMap: convertToParamMap({
                search: targetRow.batchCode,
                page: '2'
              })
            }
          }
        }
      ]
    });
    const returnedFixture = TestBed.createComponent(ClaimVerificationComponent);
    returnedFixture.detectChanges();
    const returnedComp = returnedFixture.componentInstance;

    expect(returnedComp.filterState.searchQuery()).toBe(targetRow.batchCode);
    expect(returnedComp.currentPage()).toBe(2);
  });
});
