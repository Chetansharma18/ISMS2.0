import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Step4CompletePreviewComponent } from './step4-complete-preview.component';
import { SchemeFormState } from '../scheme-form.state';
import { EoiApplyService } from '../eoi-apply.service';
import { EoiApplication } from '../eoi-apply.model';
import { OtrRegistrationService } from '../../../../registration/services/otr-registration.service';

const doc = (id: number, name: string, category: string | null, uploaded: boolean) => ({
  requiredDocumentId: id, name, category, isMandatory: true, comment: null,
  documentId: uploaded ? 100 + id : null,
  file: uploaded ? { fileName: `${name}.pdf`, contentType: 'application/pdf', sizeBytes: 2048, uploadedAt: '2026-11-24T10:00:00Z', url: '' } : null,
  allowedExtensions: ['.pdf'], maxFileSizeMb: 5
});

function application(uploadedAll: boolean, overrides: Partial<EoiApplication> = {}): EoiApplication {
  return {
    id: 3, applicationNo: 'APP-2026-000003', status: 'Draft', isEditable: true,
    notice: {
      id: 1, refNo: 'RSLDC/EOI/2026-27/01', schemeName: 'Scheme 1', schemeCategory: 'Rajvik', eoiCategory: 'GENERAL',
      description: 'Proposal', publishedDate: '2026-11-24', closingDate: '2026-11-30', durationYears: 1,
      emdFee: 100000, processFee: 25000, isFeeExempted: false, myApplication: null
    },
    otrReferenceNo: 'OTR-1', profile: {},
    steps: [
      { key: 'organisation', title: 'Organisation Details', completed: true },
      { key: 'authorized-person', title: 'Authorized Person', completed: true },
      { key: 'bank-details', title: 'Bank Details', completed: true },
      { key: 'processing-fee', title: 'Processing Fee', completed: false },
      { key: 'documents', title: 'Upload Documents', completed: uploadedAll }
    ],
    processFee: { amount: 25000, required: true, done: false, prn: null, paidAt: null },
    emd: { amount: 100000, required: true, done: false, prn: null, paidAt: null, mode: 'None', exemptionEligible: false, udyamNumber: null },
    documents: [doc(1, 'Income Proof', null, true), doc(6, 'Annexure-1: Covering Letter', 'Annexure', uploadedAll)],
    missingForSubmit: [], declarationAccepted: false, createdAt: '2026-11-24T10:00:00Z', updatedAt: null, submittedAt: null,
    dynamicAnswers: null, customFields: [],
    editCount: 0, maxEdits: 3,
    ...overrides
  };
}

describe('Step4CompletePreviewComponent', () => {
  let fixture: ComponentFixture<Step4CompletePreviewComponent>;
  let state: SchemeFormState;
  let uploadDocumentSpy: ReturnType<typeof vi.fn>;
  let completeEditSpy: ReturnType<typeof vi.fn>;

  function setup(uploadedAll: boolean, options: { editMode?: boolean; editCount?: number } = {}): void {
    const app = application(
      uploadedAll,
      options.editMode
        ? { status: 'UnderReview', isEditable: false, editCount: options.editCount ?? 0, maxEdits: 3 }
        : {}
    );
    uploadDocumentSpy = vi.fn(() => of(app));
    completeEditSpy = vi.fn(() => of({ ...app, editCount: (app.editCount ?? 0) + 1 }));
    const queryParams = options.editMode ? { eoiId: '1', edit: '1' } : { eoiId: '1' };
    const queryMap = new Map<string, string>(Object.entries(queryParams));

    TestBed.configureTestingModule({
      imports: [Step4CompletePreviewComponent],
      providers: [
        SchemeFormState,
        { provide: ActivatedRoute, useValue: { queryParams: of(queryParams), snapshot: { queryParamMap: queryMap } } },
        {
          provide: EoiApplyService,
          useValue: {
            start: () => of(app),
            uploadDocument: uploadDocumentSpy,
            completeEdit: completeEditSpy
          }
        },
        { provide: OtrRegistrationService, useValue: { load: () => throwError(() => new Error('no OTR form')) } }
      ]
    });
    state = TestBed.inject(SchemeFormState);
    fixture = TestBed.createComponent(Step4CompletePreviewComponent);
    fixture.detectChanges();
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('lists the EOI documents and annexures from the application with their upload status', () => {
    setup(false);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Documents (1 / 2 Uploaded)');
    expect(text).toContain('Income Proof');
    expect(text).toContain('Annexure-1: Covering Letter');
    expect(text).toContain('Upload the mandatory document: Annexure-1: Covering Letter.');
  });

  it('always has the EOI Form step and shows its section, even without custom fields', () => {
    setup(false);
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(state.wizardSteps().map(s => s.label)).toEqual([
      'Registration Profile', 'EOI Form', 'Upload Documents', 'Preview', 'Processing Fee', 'EMD Payment', 'Submission Receipt'
    ]);
    expect(state.stepIndexDocuments()).toBe(3);
    expect(text).toContain('The EOI Form has not been filled in yet.');
    expect(text).not.toContain('Details Required by this EOI');
  });

  it('opens the fee step only when nothing is missing and the declaration is ticked', () => {
    setup(true);
    const proceed = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .find(b => b.textContent?.includes('Proceed to Processing Fee')) as HTMLButtonElement;
    expect(state.pendingBeforeFees()).toEqual([]);
    expect(proceed().disabled).toBe(true);

    state.declarationAgreed.set(true);
    fixture.detectChanges();
    expect(proceed().disabled).toBe(false);
  });

  it('shows Replace buttons, hides wizard fee button, and records 1 edit attempt when saving in submitted edit mode', () => {
    setup(true, { editMode: true, editCount: 0 });
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(state.isSubmittedEditMode()).toBe(true);
    expect(text()).toContain('Replace');
    expect(text()).toContain('1 edit attempt will be over');
    expect(text()).not.toContain('Proceed to Processing Fee');

    const file = new File(['updated'], 'updated-income.pdf', { type: 'application/pdf' });
    state.stageDocumentReplacement(state.application()!.documents[0], file);
    state.declarationAgreed.set(true);
    fixture.detectChanges();
    expect(state.pendingReplacementCount()).toBe(1);
    expect(text()).toContain('Statutory Self-Declaration & Undertaking');

    state.saveSubmittedEdit();
    fixture.detectChanges();
    expect(uploadDocumentSpy).toHaveBeenCalledWith(3, 1, file);
    expect(completeEditSpy).toHaveBeenCalledWith(3);
    expect(state.editCount()).toBe(1);
    expect(state.remainingEdits()).toBe(2);
    expect(text()).toContain('1 edit attempt is over');
  });
});
