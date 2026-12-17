import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { Step3UploadDocumentsComponent } from './step3-upload-documents.component';
import { SchemeFormState } from '../scheme-form.state';
import { EoiApplyService } from '../eoi-apply.service';
import { EoiApplication } from '../eoi-apply.model';
import { OtrRegistrationService } from '../../../../registration/services/otr-registration.service';

const doc = (id: number, name: string, category: string | null) => ({
  requiredDocumentId: id, name, category, isMandatory: true, comment: null, documentId: null, file: null,
  allowedExtensions: ['pdf', 'jpg'], maxFileSizeMb: 5
});

function application(): EoiApplication {
  return {
    id: 3, applicationNo: 'APP-2026-000003', status: 'Draft', isEditable: true,
    notice: {
      id: 1, refNo: 'RSLDC/EOI/2026-27/01', schemeName: 'Scheme 1', schemeCategory: 'Rajvik', eoiCategory: 'GENERAL',
      description: 'Proposal', publishedDate: '2026-11-24', closingDate: '2026-11-30', durationYears: 1,
      emdFee: 100000, processFee: 25000, isFeeExempted: false, myApplication: null
    },
    otrReferenceNo: 'OTR-1', profile: {}, steps: [],
    processFee: { amount: 25000, required: true, done: false, prn: null, paidAt: null },
    emd: { amount: 100000, required: true, done: false, prn: null, paidAt: null, mode: 'None', exemptionEligible: false, udyamNumber: null },
    documents: [doc(1, 'Audited Financial Statements', null), doc(6, 'Annexure-1: Covering Letter', 'Annexure')],
    missingForSubmit: [], declarationAccepted: false, createdAt: '2026-11-24T10:00:00Z', updatedAt: null, submittedAt: null,
    dynamicAnswers: null, customFields: []
  } as EoiApplication;
}

describe('Step3UploadDocumentsComponent', () => {
  let fixture: ComponentFixture<Step3UploadDocumentsComponent>;
  const uploadDocument = vi.fn(() => of(application()));

  beforeEach(() => {
    TestBed.resetTestingModule();
    uploadDocument.mockClear();
    TestBed.configureTestingModule({
      imports: [Step3UploadDocumentsComponent],
      providers: [
        SchemeFormState,
        { provide: ActivatedRoute, useValue: { queryParams: of({ eoiId: '1' }), snapshot: { queryParamMap: new Map() } } },
        { provide: EoiApplyService, useValue: { start: () => of(application()), uploadDocument } },
        { provide: OtrRegistrationService, useValue: { load: () => throwError(() => new Error('no OTR form')) } }
      ]
    });
    TestBed.inject(SchemeFormState);
    fixture = TestBed.createComponent(Step3UploadDocumentsComponent);
    fixture.detectChanges();
  });

  const uploadButtons = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
    .filter(b => b.textContent?.trim() === 'Upload') as HTMLButtonElement[];

  it('shows an enabled Upload button per document', () => {
    expect(uploadButtons().length).toBe(2);
    expect(uploadButtons().every(b => !b.disabled)).toBe(true);
  });

  it('opens the file picker of the same row when Upload is clicked', () => {
    const button = uploadButtons()[0];
    const input = button.parentElement!.querySelector('input[type=file]') as HTMLInputElement;
    expect(input).toBeTruthy();
    const picked = vi.spyOn(input, 'click');
    button.click();
    expect(picked).toHaveBeenCalled();
  });

  it('keeps Upload clickable while a comment of the same row is being saved', () => {
    const svc = TestBed.inject(EoiApplyService) as unknown as Record<string, unknown>;
    svc['setComment'] = vi.fn(() => new Subject<EoiApplication>());
    const comment = (fixture.nativeElement as HTMLElement).querySelector('input[aria-label^="Comment for Audited"]') as HTMLInputElement;
    comment.value = 'Audited by Company 1';
    comment.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(svc['setComment']).toHaveBeenCalled();
    expect(uploadButtons()[0].disabled).toBe(false);

    const input = uploadButtons()[0].parentElement!.querySelector('input[type=file]') as HTMLInputElement;
    const file = new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    expect(uploadDocument).toHaveBeenCalledWith(3, 1, file);
  });

  it('uploads the picked file for that document', () => {
    const input = uploadButtons()[0].parentElement!.querySelector('input[type=file]') as HTMLInputElement;
    const file = new File(['%PDF'], 'statement.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    expect(uploadDocument).toHaveBeenCalledWith(3, 1, file);
  });
});
