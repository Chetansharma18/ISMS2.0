import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { PaymentPolicyEditorComponent } from './payment-policy-editor.component';
import { TableAccessService } from '../../core/permissions/table-access.service';

describe('Stage 2: PaymentPolicyEditorComponent', () => {
  function createFor(params: Record<string, string>, urlPath = 'new') {
    TestBed.configureTestingModule({
      imports: [PaymentPolicyEditorComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(params)),
            snapshot: {
              url: [{ path: urlPath }],
              queryParamMap: convertToParamMap({ schemeId: 'SCH-SAMARTH-01' })
            }
          }
        },
        {
          provide: TableAccessService,
          useValue: {
            isMock: () => false,
            loaded: () => true,
            table: () => undefined,
            can: () => true
          }
        }
      ]
    });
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
    expect(cmp.totalSplit()).toBe(80);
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
});
