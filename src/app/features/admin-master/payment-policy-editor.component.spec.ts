import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { PaymentPolicyEditorComponent } from './payment-policy-editor.component';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { SchemePaymentFoundationService } from '../scheme-payments/services/scheme-payment-foundation.service';

describe('Stage 2 (Redesigned): PaymentPolicyEditorComponent', () => {
  function createFor(
    params: Record<string, string>,
    urlPath = 'new',
    querySchemeId = 'SCH-SAMARTH-01',
    seed?: (foundation: SchemePaymentFoundationService) => void
  ) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [PaymentPolicyEditorComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(params)),
            snapshot: {
              url: [{ path: urlPath }],
              queryParamMap: convertToParamMap({ schemeId: querySchemeId })
            }
          }
        },
        {
          provide: TableAccessService,
          useValue: {
            loaded: () => true,
            table: () => undefined,
            can: () => true
          }
        }
      ]
    });
    if (seed) {
      seed(TestBed.inject(SchemePaymentFoundationService));
    }
    const fixture = TestBed.createComponent(PaymentPolicyEditorComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('preserves typed values across steps and validates installment split', () => {
    const cmp = createFor({});
    cmp.patchDraft({ maxClaimWindowDays: 60, ucLinkValidityDays: 25 });
    cmp.goToStep(2);
    cmp.addInstallment();

    expect(cmp.draft().installmentRules.length).toBe(3);
    expect(cmp.totalSplit()).toBe(100);

    cmp.updateInstallment(0, { percentage: 10 });
    expect(cmp.totalSplit()).toBe(60);
    expect(cmp.validationIssues().some(i => i.field === 'Installment Split')).toBe(true);

    cmp.goToStep(3);
    expect(cmp.draft().maxClaimWindowDays).toBe(60);
    expect(cmp.draft().ucLinkValidityDays).toBe(25);
  });

  it('opens published policies in read-only mode', () => {
    const cmp = createFor({ policyVersionId: 'POL-SAM-2026-V1' }, 'POL-SAM-2026-V1');
    expect(cmp.mode()).toBe('view-published');
    expect(cmp.isReadOnly()).toBe(true);
  });

  it('does not invent a ₹45/hr fallback and resolves mapped scheme details per scheme', () => {
    const cmp = createFor({}, 'new', 'SCH-SAMARTH-01');
    expect(cmp.draft().financialComponents).toBeUndefined();
    expect(cmp.draft().payoutBasis).toBeUndefined();

    // SAMARTH: IPA-resolved training cost, N/A hostel, Mapping unavailable toolkit
    const samarthRows = cmp.componentTableRows();
    expect(samarthRows.find(r => r.component === 'Training Cost')?.state).toBe('RESOLVED_FROM_IPA');
    expect(samarthRows.find(r => r.component.includes('Hostel'))?.state).toBe('NOT_APPLICABLE');
    expect(samarthRows.find(r => r.component.includes('Toolkit'))?.state).toBe('MAPPING_UNAVAILABLE');
    expect(cmp.componentTableColumns().some(c => c.key === 'applicability')).toBe(false);

    // Switch to Nari Shakti: category-specific rates + applicability column
    cmp.requestSchemeChange('SCH-NARI-SHAKTI-01');
    expect(cmp.draft().schemeId).toBe('SCH-NARI-SHAKTI-01');
    expect(cmp.componentTableColumns().some(c => c.key === 'applicability')).toBe(true);
    expect(cmp.componentTableRows().some(r => r.state === 'CATEGORY_RATE')).toBe(true);
  });

  it('validates Effective To against Effective From and confirms scheme switch when installments are dirty', () => {
    const cmp = createFor({}, 'new', 'SCH-SAMARTH-01');
    cmp.patchDraft({ effectiveFrom: '2026-06-15', effectiveTo: '2026-06-01' });
    expect(cmp.dateRangeError()).toContain('cannot be earlier');

    cmp.patchDraft({ effectiveTo: null });
    expect(cmp.dateRangeError()).toBe('');

    cmp.updateInstallment(0, { title: 'Edited Installment 1' });
    cmp.requestSchemeChange('SCH-NARI-SHAKTI-01');
    expect(cmp.pendingSchemeSwitch()).toBe('SCH-NARI-SHAKTI-01');
    expect(cmp.draft().schemeId).toBe('SCH-SAMARTH-01');

    cmp.confirmSchemeSwitch('SCH-NARI-SHAKTI-01');
    expect(cmp.pendingSchemeSwitch()).toBeNull();
    expect(cmp.draft().schemeId).toBe('SCH-NARI-SHAKTI-01');
  });

  it('preserves historical payoutBasis and financialComponents on legacy drafts', () => {
    const cmp = createFor({ policyVersionId: 'POL-LEGACY-DRAFT' }, 'edit', 'SCH-SAMARTH-01', foundation => {
      const base = foundation.policies()[0];
      foundation.saveDraftPolicy({
        ...base,
        policyVersionId: 'POL-LEGACY-DRAFT',
        status: 'DRAFT',
        payoutBasis: 'PER_TRAINEE_HOUR',
        eligibleCategories: ['Women'],
        financialComponents: {
          trainingCost: { enabled: true, rate: 45 },
          hostelCost: { enabled: false, rate: 0 },
          toolkitCost: { enabled: true, rate: 1200 },
          incentiveCost: { enabled: false, rate: 0 }
        }
      });
    });

    expect(cmp.mode()).toBe('edit-draft');
    cmp.patchDraft({ maxClaimWindowDays: 50 });
    cmp.saveDraft();

    expect(cmp.draft().payoutBasis).toBe('PER_TRAINEE_HOUR');
    expect(cmp.draft().financialComponents?.trainingCost.rate).toBe(45);
    expect(cmp.draft().financialComponents?.toolkitCost.rate).toBe(1200);
  });
});
