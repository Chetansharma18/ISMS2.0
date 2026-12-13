import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApiUrl } from '../../core/config/api.config';
import { provideApiHttp } from '../../core/http/http.providers';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import { OtrFullFormResponse, OtrStepRecord } from './models/otr-api.model';
import { RegistrationShellComponent } from './registration-shell.component';
import { OtrRegistrationService } from './services/otr-registration.service';
import { StorageService } from '../../core/services/storage.service';
import { stepFields } from './otr-form.util';

const fx = (fieldKey: string, label: string, fieldType: string, isRequired: boolean, sectionName: string) =>
  ({ fieldKey, label, fieldType, isRequired, sectionName });

const FORM: OtrFullFormResponse = {
  version: 1,
  title: 'Organization Registration',
  description: 'Please provide the required details to complete the registration process.',
  steps: [
    {
      stepKey: 'organisation', stepTitle: 'Organisation Details', stepSubtitle: 'Step 1 of the application',
      dynamicFormId: null, dynamicFormVersion: null, hasDynamicForm: false, dynamicSchema: null,
      fixedFields: [
        fx('organisationName', 'Organisation Name', 'text', true, '1. Basic Organisation Details'),
        fx('organisationPan', 'Organisation PAN', 'text', true, '2. Registration & Documents'),
        fx('panCardDoc', 'Organisation PAN Card', 'file', true, '2. Registration & Documents')
      ]
    },
    {
      stepKey: 'authorized-person', stepTitle: 'Authorized Person Details', stepSubtitle: 'Step 2 of the application',
      dynamicFormId: null, dynamicFormVersion: null, hasDynamicForm: false, dynamicSchema: null,
      fixedFields: [
        fx('firstName', 'First Name', 'text', true, '1. Personal Information'),
        fx('identityDocumentDoc', 'Upload Identity Document', 'file', true, '3. Identity Verification')
      ]
    },
    {
      stepKey: 'bank-details', stepTitle: 'Organisation Bank Details', stepSubtitle: 'Step 3 of the application',
      dynamicFormId: null, dynamicFormVersion: null, hasDynamicForm: false, dynamicSchema: null,
      fixedFields: [fx('ifscCode', 'IFSC Code', 'text', true, '1. Bank & Account Details')]
    }
  ]
};

const org = (changes: Partial<OtrStepRecord> = {}): OtrStepRecord =>
  ({ id: 1, status: 'Draft', organisationName: 'Company 1', organisationPan: 'ABCDE1234F', ...changes });
const person = (changes: Partial<OtrStepRecord> = {}): OtrStepRecord => ({ id: 2, status: 'Draft', firstName: 'Scheme', ...changes });
const bank = (changes: Partial<OtrStepRecord> = {}): OtrStepRecord => ({ id: 3, status: 'Draft', bankName: 'State Bank of India', ifscCode: 'SBIN0001234', ...changes });

const url = (path: string) => buildApiUrl(path);

describe('RegistrationShellComponent (OTR on /api/otr)', () => {
  let fixture: ComponentFixture<RegistrationShellComponent>;
  let component: RegistrationShellComponent;
  let backend: HttpTestingController;
  let errors: string[];

  beforeEach(async () => {
    sessionStorage?.clear?.();
    globalThis?.localStorage?.clear?.();
    await TestBed.configureTestingModule({
      imports: [RegistrationShellComponent],
      providers: [provideRouter([]), provideApiHttp(), provideHttpClientTesting()]
    }).compileComponents();

    errors = [];
    const notifications = TestBed.inject(NotificationService);
    notifications.error = (message: string) => { errors.push(message); };
    notifications.success = () => undefined;

    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(RegistrationShellComponent);
    component = fixture.componentInstance;
  });

  /** Answers the step re-reads (GET /otr/form/steps/{key}) made on opening a step: no change. */
  const flushStepReads = () => backend.match(r => r.url.includes('/otr/form/steps/')).forEach(r => r.flush(null));

  afterEach(() => {
    flushStepReads();
    backend.verify();
  });

  /** An empty answer, as ASP.NET sends for a step that was never saved (Ok(null) -> 204). */
  const empty = (req: TestRequest) => req.flush(null, { status: 204, statusText: 'No Content' });

  function start(records: { organisation?: OtrStepRecord | null; person?: OtrStepRecord | null; bank?: OtrStepRecord | null } = {}): void {
    fixture.detectChanges();
    backend.expectOne(url('/otr/form')).flush(FORM);
    // Dropdown data comes from /otr/lookups (OTR permission only), not from the masters.
    backend.expectOne(url('/otr/lookups')).flush({ sectors: [{ id: 3, name: 'Agriculture' }], districts: [{ id: 11, name: 'Jaipur', state: 'Rajasthan' }] });
    backend.expectNone(r => r.url.endsWith('/master/sectors') || r.url.endsWith('/master/districts'));
    const reply = (path: string, record: OtrStepRecord | null | undefined) => {
      const req = backend.expectOne(url(path));
      if (record) req.flush(record); else empty(req);
    };
    reply('/otr/me', records.organisation);
    reply('/otr/me/authorized-person', records.person);
    reply('/otr/me/bank-details', records.bank);
    fixture.detectChanges();
  }

  it('fills the sector and district dropdowns from /otr/lookups', () => {
    start();
    const lookups = TestBed.inject(OtrRegistrationService).lookups();
    expect(lookups.sectors).toEqual([{ id: 3, name: 'Agriculture' }]);
    expect(lookups.districts).toEqual([{ id: 11, name: 'Jaipur', state: 'Rajasthan' }]);
  });

  it('falls back to the masters when /otr/lookups fails', () => {
    fixture.detectChanges();
    backend.expectOne(url('/otr/form')).flush(FORM);
    backend.expectOne(url('/otr/lookups')).flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    backend.match(r => r.url.endsWith('/master/sectors')).forEach(r => r.flush([{ id: 3, sectorName: 'Agriculture', sectorCode: 'AGR', isActive: true }]));
    backend.match(r => r.url.endsWith('/master/districts')).forEach(r => r.flush([{ id: 11, name: 'Jaipur', state: 'Rajasthan', isActive: true }]));
    backend.match(r => r.url.endsWith('/master/states')).forEach(r => r.flush([{ id: 1, code: 'RJ', name: 'Rajasthan', isActive: true }]));
    for (const path of ['/otr/me', '/otr/me/authorized-person', '/otr/me/bank-details']) empty(backend.expectOne(url(path)));
    // A 403 may also reload the permissions.
    backend.match(r => r.url.includes('/auth/permissions')).forEach(r => r.flush({ tables: [] }));
    expect(TestBed.inject(OtrRegistrationService).lookups().sectors).toEqual([{ id: 3, name: 'Agriculture' }]);
    expect(TestBed.inject(OtrRegistrationService).lookups().states).toEqual([{ id: 1, code: 'RJ', name: 'Rajasthan' }]);
  });

  it('renders the fields of GET /otr/form and starts at the first unsaved step', () => {
    start({ organisation: org() });
    expect(component.loading()).toBe(false);
    expect(component.activeStep()).toBe(2);
    expect(component.values()['organisation']['organisationName']).toBe('Company 1');
    expect(fixture.nativeElement.textContent).toContain('First Name');
    expect(component.completedSteps()).toEqual([1]);
  });

  it('saves the step with POST on Next Step and moves on when the backend accepts it', () => {
    start();
    const step = component.form()!.steps[0];
    const panField = stepFields(step).find(f => f.key === 'panCardDoc')!;
    component.onValueChange(step, 'organisationName', 'Company 1');
    component.onValueChange(step, 'organisationPan', 'abcde1234f');
    component.uploadDocument(panField, new File(['%PDF-1.4'], 'pan.pdf', { type: 'application/pdf' }));
    component.nextStep();

    const req = backend.expectOne(url('/otr/me/organisation'));
    expect(req.request.method).toBe('POST');
    // Sent as typed: the backend trims and upper-cases.
    expect(req.request.body['organisationName']).toBe('Company 1');
    expect(req.request.body['organisationPan']).toBe('abcde1234f');
    expect('panCardDoc' in req.request.body).toBe(false);
    req.flush(org());

    backend.expectOne(url('/otr/me/documents/pan-card')).flush(org({ panCardFileName: 'pan.pdf' }));

    expect(component.activeStep()).toBe(2);
    expect(component.values()['organisation']['organisationPan']).toBe('ABCDE1234F');
  });

  it('stays on the step and shows the backend messages under the fields on 400', () => {
    start();
    const panField = stepFields(component.form()!.steps[0]).find(f => f.key === 'panCardDoc')!;
    component.uploadDocument(panField, new File(['%PDF-1.4'], 'pan.pdf', { type: 'application/pdf' }));
    component.nextStep();
    backend.expectOne(url('/otr/me/organisation')).flush(
      { success: false, code: 'VALIDATION_FAILED', message: 'Validation failed.', errors: [{ code: 'VALIDATION_ERROR', field: 'OrganisationName', message: 'Organisation name is required.' }] },
      { status: 400, statusText: 'Bad Request' }
    );
    fixture.detectChanges();

    expect(component.activeStep()).toBe(1);
    expect(component.activeErrors()).toEqual({ organisationName: 'Organisation name is required.' });
    expect(fixture.nativeElement.textContent).toContain('Organisation name is required.');
    expect(errors[0]).toContain('Organisation Details');

    component.onValueChange(component.form()!.steps[0], 'organisationName', 'Company 1');
    expect(component.activeErrors()['organisationName']).toBeUndefined();
  });

  it('shows ASP.NET model binding errors (ProblemDetails) under their fields too', () => {
    start();
    const panField = stepFields(component.form()!.steps[0]).find(f => f.key === 'panCardDoc')!;
    component.uploadDocument(panField, new File(['%PDF-1.4'], 'pan.pdf', { type: 'application/pdf' }));
    component.nextStep();
    backend.expectOne(url('/otr/me/organisation')).flush(
      {
        title: 'One or more validation errors occurred.', status: 400,
        errors: { OrganisationPan: ['The OrganisationPan field is required.'], request: ['The request field is required.'] }
      },
      { status: 400, statusText: 'Bad Request' }
    );
    expect(component.activeErrors()).toEqual({ organisationPan: 'The OrganisationPan field is required.' });
  });

  it('stages a selected document without uploading immediately, then uploads on Next Step', () => {
    start({ organisation: org() });
    expect(component.activeStep()).toBe(2);
    const step = component.form()!.steps[1];
    const field = stepFields(step).find(f => f.key === 'identityDocumentDoc')!;
    const file = new File(['%PDF-1.4'], 'id.pdf', { type: 'application/pdf' });
    component.onValueChange(step, 'firstName', 'Scheme');
    component.uploadDocument(field, file);

    // Selecting a document only stages it locally; no immediate upload call happens.
    backend.expectNone(url('/otr/me/documents/identity-document'));
    expect(component.pendingDocuments()['identityDocumentDoc']).toBe(file);
    expect(component.documents()['identityDocumentDoc']?.fileName).toBe('id.pdf');

    component.nextStep();
    const saveReq = backend.expectOne(url('/otr/me/authorized-person'));
    expect(saveReq.request.method).toBe('POST');
    saveReq.flush(person());

    const upload = backend.expectOne(url('/otr/me/documents/identity-document'));
    expect(upload.request.method).toBe('POST');
    expect((upload.request.body as FormData).get('file')).toBeInstanceOf(File);
    upload.flush(org());
    backend.expectOne(url('/otr/me/authorized-person')).flush(person({ identityDocumentFileName: 'id.pdf' }));

    expect(component.pendingDocuments()['identityDocumentDoc']).toBeUndefined();
    expect(component.documents()['identityDocumentDoc']?.fileName).toBe('id.pdf');
    expect(component.uploadingField()).toBeNull();
    expect(component.activeStep()).toBe(3);
  });

  it('shows an upload error from the backend under the field when submitting staged documents', () => {
    start();
    const step = component.form()!.steps[0];
    const field = stepFields(step).find(f => f.key === 'panCardDoc')!;
    component.onValueChange(step, 'organisationName', 'Company 1');
    component.onValueChange(step, 'organisationPan', 'ABCDE1234F');
    component.uploadDocument(field, new File(['x'], 'pan.exe'));
    backend.expectNone(url('/otr/me/documents/pan-card'));

    component.nextStep();
    backend.expectOne(url('/otr/me/organisation')).flush(org());
    backend.expectOne(url('/otr/me/documents/pan-card')).flush(
      { success: false, code: 'BAD_REQUEST', message: 'Organisation PAN Card: only .PDF, .JPG, .JPEG, .PNG files are allowed.' },
      { status: 400, statusText: 'Bad Request' }
    );
    expect(component.activeStep()).toBe(1);
    expect(component.activeErrors()['panCardDoc']).toContain('only .PDF');
    expect(errors[errors.length - 1]).toContain('Organisation Details details were saved, but the document upload failed');

    // Retrying with a valid file uploads only the failed document (no redundant PUT/PATCH or reason dialog).
    const validFile = new File(['%PDF-1.4'], 'pan.pdf', { type: 'application/pdf' });
    component.uploadDocument(field, validFile);
    component.nextStep();
    expect(component.reasonOpen()).toBe(false);
    backend.expectNone(url('/otr/me/organisation'));

    const retryDocReq = backend.expectOne(url('/otr/me/documents/pan-card'));
    expect(retryDocReq.request.method).toBe('POST');
    retryDocReq.flush(org({ panCardFileName: 'pan.pdf' }));

    expect(component.pendingDocuments()['panCardDoc']).toBeUndefined();
    expect(component.activeErrors()['panCardDoc']).toBeUndefined();
    expect(component.activeStep()).toBe(2);
  });

  it('retries only the failed document after Reason + PATCH succeeded in submitted Edit OTR', () => {
    start({
      organisation: org({ status: 'Submitted', panCardFileName: 'old_pan.pdf' }),
      person: person({ status: 'Submitted', identityDocumentFileName: 'id.pdf' }),
      bank: bank({ status: 'Submitted' })
    });
    component.enableEditMode(1);
    flushStepReads();

    const step = component.form()!.steps[0];
    const field = stepFields(step).find(f => f.key === 'panCardDoc')!;
    component.uploadDocument(field, new File(['%PDF-1.4'], 'bad_pan.pdf', { type: 'application/pdf' }));
    component.nextStep();
    expect(component.reasonOpen()).toBe(true);

    component.changeReason.set('Replace PAN');
    component.confirmReason();

    backend.expectOne(url('/otr/me/organisation')).flush(org({ status: 'Submitted', panCardFileName: 'old_pan.pdf' }));
    backend.expectOne(url('/otr/me/documents/pan-card')).flush(
      { success: false, code: 'BAD_REQUEST', message: 'Corrupt PDF file.' },
      { status: 400, statusText: 'Bad Request' }
    );

    expect(component.activeStep()).toBe(1);
    expect(component.activeErrors()['panCardDoc']).toContain('Corrupt PDF file.');

    // Replacing and retrying does NOT re-prompt for a second reason or resend PATCH.
    component.uploadDocument(field, new File(['%PDF-1.4'], 'fixed_pan.pdf', { type: 'application/pdf' }));
    component.nextStep();
    expect(component.reasonOpen()).toBe(false);
    backend.expectNone(url('/otr/me/organisation'));

    const putDocReq = backend.expectOne(url('/otr/me/documents/pan-card'));
    expect(putDocReq.request.method).toBe('PUT');
    putDocReq.flush(org({ status: 'Submitted', panCardFileName: 'fixed_pan.pdf' }));

    expect(component.activeStep()).toBe(2);
  });

  it('stages replacement documents during submitted Edit OTR without auto-uploading and uploads after Save changes', () => {
    start({
      organisation: org({ status: 'Submitted', panCardFileName: 'old_pan.pdf' }),
      person: person({ status: 'Submitted', identityDocumentFileName: 'id.pdf' }),
      bank: bank({ status: 'Submitted' })
    });
    component.enableEditMode(1);
    flushStepReads();
    expect(component.activeStep()).toBe(1);

    const step = component.form()!.steps[0];
    const field = stepFields(step).find(f => f.key === 'panCardDoc')!;
    const replacement = new File(['%PDF-1.4'], 'new_pan.pdf', { type: 'application/pdf' });
    component.uploadDocument(field, replacement);

    // Must not auto-upload on change!
    backend.expectNone(url('/otr/me/documents/pan-card'));
    expect(component.documents()['panCardDoc']?.fileName).toBe('new_pan.pdf');

    // Removing the staged replacement discards it locally without deleting the saved server document.
    component.removeDocument(field);
    backend.expectNone(url('/otr/me/documents/pan-card'));
    expect(component.documents()['panCardDoc']?.fileName).toBe('old_pan.pdf');

    // Stage again and commit via Next Step + Reason modal -> PATCH + PUT.
    component.uploadDocument(field, replacement);
    backend.expectNone(url('/otr/me/documents/pan-card'));
    component.nextStep();
    expect(component.reasonOpen()).toBe(true);

    component.changeReason.set('Updated PAN card');
    component.confirmReason();

    const patchReq = backend.expectOne(url('/otr/me/organisation'));
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush(org({ status: 'Submitted', panCardFileName: 'old_pan.pdf' }));

    const putDocReq = backend.expectOne(url('/otr/me/documents/pan-card'));
    expect(putDocReq.request.method).toBe('PUT');
    putDocReq.flush(org({ status: 'Submitted', panCardFileName: 'new_pan.pdf' }));

    expect(component.activeStep()).toBe(2);
  });

  it('submits the declaration and opens the success dialog', () => {
    start({ organisation: org(), person: person(), bank: bank() });
    expect(component.activeStep()).toBe(4);
    component.onDeclarationChange(true);
    component.submit();
    const req = backend.expectOne(url('/otr/me/submit'));
    expect(req.request.body).toEqual({ declarationAccepted: true });
    req.flush(org({ status: 'Submitted' }));
    backend.expectOne(url('/otr/me')).flush(org({ status: 'Submitted' }));
    backend.expectOne(url('/otr/me/authorized-person')).flush(person({ status: 'Submitted' }));
    backend.expectOne(url('/otr/me/bank-details')).flush(bank({ status: 'Submitted' }));

    expect(component.submittedOpen()).toBe(true);
    expect(component.readOnly()).toBe(true);
  });

  it('saves step details to localStorage on Save and removes them when submit succeeds', () => {
    const storage = TestBed.inject(StorageService);
    const backing = new Map<string, unknown>();
    storage.getItem = <T>(key: string) => (backing.has(key) ? (backing.get(key) as T) : null);
    storage.setItem = (key: string, value: unknown) => { backing.set(key, value); };
    storage.removeItem = (key: string) => { backing.delete(key); };

    start();
    const step = component.form()!.steps[0];
    component.onValueChange(step, 'organisationName', 'Draft Org Name');
    component.saveDraft();
    backend.expectNone(url('/otr/me/organisation'));

    const storedKey = Array.from(backing.keys()).find(k => k.startsWith('isms_otr_local_draft'));
    expect(storedKey).toBeDefined();
    expect(JSON.stringify(backing.get(storedKey!))).toContain('Draft Org Name');

    // Simulate closing and reopening the registration: local draft restores the unsaved fields.
    component.load();
    backend.expectOne(url('/otr/form')).flush(FORM);
    backend.expectOne(url('/otr/lookups')).flush({ sectors: [], districts: [] });
    backend.expectOne(url('/otr/me')).flush(null, { status: 204, statusText: 'No Content' });
    backend.expectOne(url('/otr/me/authorized-person')).flush(null, { status: 204, statusText: 'No Content' });
    backend.expectOne(url('/otr/me/bank-details')).flush(null, { status: 204, statusText: 'No Content' });
    expect(component.values()['organisation']['organisationName']).toBe('Draft Org Name');

    // Final submit removes the local draft once the backend accepts the registration.
    component.onDeclarationChange(true);
    component.submit();
    backend.expectOne(url('/otr/me/submit')).flush(org({ status: 'Submitted' }));
    backend.expectOne(url('/otr/me')).flush(org({ status: 'Submitted' }));
    backend.expectOne(url('/otr/me/authorized-person')).flush(person({ status: 'Submitted' }));
    backend.expectOne(url('/otr/me/bank-details')).flush(bank({ status: 'Submitted' }));
    expect(backing.has(storedKey!)).toBe(false);
  });

  it('shows the declaration error the backend returns on submit', () => {
    start({ organisation: org(), person: person(), bank: bank() });
    component.submit();
    backend.expectOne(url('/otr/me/submit')).flush(
      { code: 'VALIDATION_FAILED', message: 'Validation failed.', errors: [{ field: 'DeclarationAccepted', message: 'Declaration must be accepted to submit.' }] },
      { status: 400, statusText: 'Bad Request' }
    );
    fixture.detectChanges();
    expect(component.submittedOpen()).toBe(false);
    expect(component.generalErrors()['declarationAccepted']).toBe('Declaration must be accepted to submit.');
    expect(fixture.nativeElement.textContent).toContain('Declaration must be accepted to submit.');
  });

  it('opens a submitted registration read-only on the review step', () => {
    start({ organisation: org({ status: 'Submitted' }), person: person({ status: 'Submitted' }), bank: bank({ status: 'Submitted' }) });
    expect(component.activeStep()).toBe(4);
    expect(component.readOnly()).toBe(true);
    component.goToStep(1);
    expect(component.activeStep()).toBe(1);
    backend.expectNone(url('/otr/me/organisation'));
  });

  it('re-reads the open step and draws FormManager fields published after the form was loaded', () => {
    start();
    const req = backend.expectOne(url('/otr/form/steps/organisation'));
    const step = FORM.steps[0];
    req.flush({
      ...step,
      dynamicFormId: 12, dynamicFormVersion: 1, hasDynamicForm: true,
      dynamicSchema: { title: 'Extra', fields: [{ fieldKey: 'cinNumber', label: 'CIN Number', fieldType: 'text', isRequired: false, displayOrder: 1, colSpan: 6 }] }
    });
    fixture.detectChanges();
    expect(component.form()!.steps[0].dynamicFormId).toBe(12);
    expect(component.values()['organisation']['dynamic.cinNumber']).toBe('');
    expect(fixture.nativeElement.textContent).toContain('CIN Number');
  });

  it('asks for a reason and saves a change to a saved step with PATCH', () => {
    start({
      organisation: org({ panCardFileName: 'pan.pdf' }),
      person: person({ identityDocumentFileName: 'id.pdf' })
    });
    component.goToStep(1);
    flushStepReads();
    const step = component.form()!.steps[0];

    // Nothing changed: no call, the screen just moves on.
    component.nextStep();
    backend.expectNone(url('/otr/me/organisation'));
    expect(component.activeStep()).toBe(2);

    component.goToStep(1);
    flushStepReads();
    component.onValueChange(step, 'organisationName', 'Company 2');
    component.nextStep();
    expect(component.reasonOpen()).toBe(true);
    backend.expectNone(url('/otr/me/organisation'));

    component.confirmReason(); // no reason yet
    expect(component.reasonOpen()).toBe(true);

    component.changeReason.set('Name changed');
    component.confirmReason();
    const req = backend.expectOne(url('/otr/me/organisation'));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body['reason']).toBe('Name changed');
    expect(req.request.body['organisationName']).toBe('Company 2');
    req.flush(org({ organisationName: 'Company 2' }));
    expect(component.activeStep()).toBe(2);
  });

  it('shows the change history of the registration', () => {
    start({ organisation: org() });
    expect(component.hasSavedSteps()).toBe(true);
    component.openHistory();
    backend.expectOne(url('/otr/me/update-logs')).flush([
      { id: 1, section: 'OrganisationDetails', action: 'Create', targetRecordId: 1, reason: 'Initial creation', changedFields: ['*'], createdAt: '2026-01-02T10:00:00Z' }
    ]);
    expect(component.historyOpen()).toBe(true);
    expect(component.historyLogs().length).toBe(1);
  });

  it('hides Change History and skips /otr/me/update-logs when OtrMeUpdateLogs view permission is denied', () => {
    const allowLogs = signal(false);
    const tableAccess = TestBed.inject(TableAccessService) as unknown as {
      loaded: () => boolean;
      can: (table: string, method?: string) => boolean;
    };
    tableAccess.loaded = signal(true);
    tableAccess.can = (table: string, method?: string) =>
      table === 'OtrMeUpdateLogs' && method === 'GET' ? allowLogs() : true;

    start({ organisation: org() });
    expect(component.hasSavedSteps()).toBe(true);
    expect(component.canViewHistory()).toBe(false);
    expect(fixture.nativeElement.textContent).not.toContain('Change History');

    component.openHistory();
    backend.expectNone(url('/otr/me/update-logs'));
    expect(component.historyOpen()).toBe(false);

    allowLogs.set(true);
    fixture.detectChanges();
    expect(component.canViewHistory()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Change History');
  });

  it('explains a missing permission instead of showing an empty form', () => {
    fixture.detectChanges();
    backend.expectOne(url('/otr/form')).flush({ code: 'FORBIDDEN', message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    // The parallel calls were cancelled when the form request failed; a 403 may also reload the permissions.
    backend.match(() => true).filter(r => !r.cancelled).forEach(r => r.flush(null));
    expect(component.loadError()).toContain('does not have access');
  });

  it('enables only sections permitted for update in edit mode and skips unpermitted sections on Next/Previous', () => {
    const tableAccess = TestBed.inject(TableAccessService) as unknown as {
      loaded: () => boolean;
      can: (table: string, method?: string) => boolean;
    };
    tableAccess.loaded = signal(true);
    tableAccess.can = (table: string, method = 'GET') => {
      if (table === 'OtrMeOrganisation') return method === 'GET' || method === 'PUT';
      if (table === 'OtrMeAuthorizedPerson') return false; // neither GET nor PUT permitted
      if (table === 'OtrMeBankDetails') return method === 'GET' || method === 'PUT';
      return true;
    };

    fixture.detectChanges();
    backend.expectOne(url('/otr/form')).flush(FORM);
    backend.expectOne(url('/otr/lookups')).flush({ sectors: [], districts: [] });
    backend.expectOne(url('/otr/me')).flush(org({ status: 'Submitted', panCardFileName: 'pan.pdf' }));
    backend.expectNone(url('/otr/me/authorized-person'));
    backend.expectOne(url('/otr/me/bank-details')).flush(bank({ status: 'Submitted' }));
    fixture.detectChanges();

    expect(component.activeStep()).toBe(4);
    expect(component.viewableStepKeys()).toEqual(['organisation', 'bank-details']);

    component.enableEditMode();
    flushStepReads();
    expect(component.activeStep()).toBe(1);
    expect(component.stepperSteps().map(s => !!s.disabled)).toEqual([false, true, false, false]);
    expect(component.hasPreviousNavigableStep()).toBe(false);

    // Clicking Next Step from Organisation skips unpermitted Step 2 (Authorized Person) and moves to Bank Details (3).
    component.nextStep();
    flushStepReads();
    expect(component.activeStep()).toBe(3);
    expect(component.hasPreviousNavigableStep()).toBe(true);

    // Clicking Previous from Bank Details (3) skips Step 2 and returns to Organisation (1).
    component.previousStep();
    flushStepReads();
    expect(component.activeStep()).toBe(1);
  });

  it('opens the first permitted editable section when Edit OTR is clicked and step 1 has no PUT permission', () => {
    const tableAccess = TestBed.inject(TableAccessService) as unknown as {
      loaded: () => boolean;
      can: (table: string, method?: string) => boolean;
    };
    tableAccess.loaded = signal(true);
    tableAccess.can = (table: string, method = 'GET') => {
      if (table === 'OtrMeOrganisation') return method === 'GET';
      if (table === 'OtrMeAuthorizedPerson') return method === 'GET';
      if (table === 'OtrMeBankDetails') return method === 'GET' || method === 'PUT';
      return true;
    };

    start({
      organisation: org({ status: 'Submitted' }),
      person: person({ status: 'Submitted' }),
      bank: bank({ status: 'Submitted' })
    });

    component.enableEditMode();
    flushStepReads();
    expect(component.activeStep()).toBe(3);
    expect(component.readOnly()).toBe(false);
    expect(component.hasPreviousNavigableStep()).toBe(false);
    expect(component.stepperSteps().map(s => !!s.disabled)).toEqual([true, true, false, false]);
  });

  it('does not prompt for Reason for change when moving to another section or clicking Next without changes despite stale local draft', () => {
    const storage = TestBed.inject(StorageService);
    const backing = new Map<string, unknown>();
    backing.set('isms_otr_local_draft_guest', {
      editMode: true,
      steps: { organisation: { organisationName: 'Old Unsaved Name' } },
      savedAt: '2026-01-01T09:00:00Z'
    });
    storage.getItem = <T>(key: string) => (backing.has(key) ? (backing.get(key) as T) : null);
    storage.setItem = (key: string, value: unknown) => { backing.set(key, value); };
    storage.removeItem = (key: string) => { backing.delete(key); };

    start({
      organisation: org({ status: 'Submitted', panCardFileName: 'pan.pdf', updatedAt: '2026-01-02T10:00:00Z' }),
      person: person({ status: 'Submitted', identityDocumentFileName: 'id.pdf', updatedAt: '2026-01-02T10:00:00Z' }),
      bank: bank({ status: 'Submitted', updatedAt: '2026-01-02T10:00:00Z' })
    });

    component.enableEditMode(1);
    flushStepReads();
    expect(component.values()['organisation']['organisationName']).toBe('Company 1');

    // Clicking Next Step or another section without changes must not open Reason modal.
    component.nextStep();
    flushStepReads();
    expect(component.reasonOpen()).toBe(false);
    expect(component.activeStep()).toBe(2);

    component.goToStep(3);
    flushStepReads();
    expect(component.reasonOpen()).toBe(false);
    expect(component.activeStep()).toBe(3);
  });
});
