import { DestroyRef, Injectable, WritableSignal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { validateFormFieldInput } from '../../../../shared/utils/field-validation.util';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, concatMap, forkJoin, from, last, of, switchMap } from 'rxjs';
import { OtrFormService } from '../../../registration/services/otr-form.service';
import { OtrRegistrationService } from '../../../registration/services/otr-registration.service';
import { OtrDocument, OtrFormDef, OtrRecords, OtrStepValues } from '../../../registration/models/otr-api.model';
import { documentBase, documentsFrom, formSteps, initialStepValues, stepFields, stepOfField } from '../../../registration/otr-form.util';
import { Step1OrgDetails, OfficerInCharge, Step3AuthorizedPerson, Step4BankDetails } from '../../../registration/models/otr-form.model';
import { MemoryStoreService } from '../../../../core/services/memory-store.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { PortalNotificationService } from '../../../../core/services/portal-notification.service';
import { formatDateTime, formatInr, scrollPageToTop } from '../../../../shared/utils';
import { StepperStep } from '../../../../shared/components/stepper/stepper.component';
import { EoiApplyService } from './eoi-apply.service';
import { EoiAnswerValue, EoiApplication, EoiApplyDocument, EoiCustomField, EoiPaymentFee } from './eoi-apply.model';
import {
  NoticeHeader,
  PaymentReturn,
  answerErrors,
  completedApplySteps,
  errorText,
  initialAnswers,
  noticeHeader,
  paymentModeText,
  paymentReturnFrom,
  pendingBeforeFees,
  postToGateway,
  splitApplyDocuments,
  toWizardDocuments
} from './eoi-apply.util';
import { EoiDocumentItem } from './scheme-form.model';
import { SchemeFormReceiptsService, SchemeReceiptData } from './scheme-form-receipts.service';
import { numberToIndianWords } from './scheme-form.util';
import {
  MAX_ROWS,
  ProposalErrors,
  ProposalForm,
  ProposalRowList,
  ProposalSection,
  ROW_FACTORIES,
  emptyProposal,
  proposalErrorsFrom,
  proposalForm,
  toProposalRequest,
  validateProposal,
  withoutListErrors
} from './proposal-details.util';

/** Sorted distinct master names for a dropdown. */
const uniqueNames = (list: readonly { name: string }[]): string[] =>
  Array.from(new Set(list.map(x => x.name.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b));

/** A payment RPP has not settled yet is checked again every 30 seconds, for up to 10 minutes. */
const PENDING_RECHECK_MS = 30_000;
const PENDING_RECHECKS = 20;

/** The backend's message for a payment the bank has not confirmed yet. */
const isAwaitingBank = (message: string) => /awaiting confirmation/i.test(message);

/** The declaration is ticked before the applicant leaves for the payment gateway; it is sent with Submit. */
const DECLARATION_KEY = (applicationId: number) => `eoi-apply-declaration-${applicationId}`;

/**
 * Component-scoped state and actions of the Apply for EOI wizard (provided by SchemeFormComponent and injected by
 * the step components). Everything comes from the applicant's application on the backend (`/api/eoi/apply`):
 * profile (copied from the OTR), answers, documents, the RPP fee payments and the submission.
 */
@Injectable()
export class SchemeFormState {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly otrFormService = inject(OtrFormService);
  private readonly receipts = inject(SchemeFormReceiptsService);
  private readonly storage = inject(MemoryStoreService);
  private readonly api = inject(EoiApplyService);
  private readonly otrApi = inject(OtrRegistrationService);
  private readonly notifications = inject(NotificationService, { optional: true });
  private readonly portalNotifications = inject(PortalNotificationService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  currentStep = signal<number>(1);

  // ---- Backend application -------------------------------------------------------------------

  /** The applicant's application for this EOI, as the backend last returned it. */
  readonly application = signal<EoiApplication | null>(null);
  readonly loading = signal<boolean>(false);
  /** Why the application could not be opened (no EOI id, OTR not submitted, EOI closed ...). */
  readonly loadError = signal<string>('');
  /** OTR form definition, used to show the profile copied from the OTR. Null when it could not be read. */
  readonly otrForm = signal<OtrFormDef | null>(null);

  /** True once the backend has the application as submitted. */
  readonly submitted = computed(() => !!this.application() && this.application()!.status !== 'Draft');
  /** True when opened from EOI Status with `?edit=1`. */
  readonly isEditQuery = signal<boolean>(false);
  /**
   * Post-submission preview-only edit mode: only active when the EOI application is already submitted
   * and opened via `?edit=1`. Hides the 7-step wizard and shows only the Preview with document replacement.
   */
  readonly isSubmittedEditMode = computed(() => this.isEditQuery() && this.submitted());
  readonly editCount = computed(() => this.application()?.editCount ?? 0);
  readonly maxEdits = computed(() => this.application()?.maxEdits ?? 3);
  readonly remainingEdits = computed(() => Math.max(0, this.maxEdits() - this.editCount()));
  readonly nextEditAttempt = computed(() => Math.min(this.maxEdits(), this.editCount() + 1));
  readonly remainingAfterCurrentEdit = computed(() => Math.max(0, this.maxEdits() - (this.editCount() + 1)));

  /** Staged replacement files keyed by requiredDocumentId (uploaded together when saving an edit attempt). */
  readonly pendingReplacements = signal<Record<number, File>>({});
  /** Staged registration profile document replacements keyed by OTR fieldKey. */
  readonly pendingProfileReplacements = signal<Record<string, File>>({});
  readonly profileDocErrors = signal<Record<string, string>>({});
  readonly pendingReplacementCount = computed(
    () => Object.keys(this.pendingReplacements()).length + Object.keys(this.pendingProfileReplacements()).length
  );
  readonly savingSubmittedEdit = signal<boolean>(false);
  readonly editSaveError = signal<string>('');
  /** Shown after a post-submission edit attempt is saved (e.g. "1 edit attempt is over..."). */
  readonly editCompletedMessage = signal<string>('');

  /** Scheme strip values from the EOI the application belongs to. */
  readonly header = computed<NoticeHeader | null>(() => {
    const app = this.application();
    return app ? noticeHeader(app.notice) : null;
  });

  readonly schemeTitle = computed(() => this.header()?.title ?? '');
  readonly schemeRefNo = signal<string>('');
  readonly schemeName = computed(() => this.header()?.schemeName ?? '');
  readonly schemeCategory = computed(() => this.header()?.schemeCategory ?? '');
  readonly schemeEoiCategory = computed(() => this.header()?.eoiCategory ?? '');
  readonly schemeDatePublished = computed(() => this.header()?.publishedDate ?? '');
  readonly schemeClosingDate = computed(() => this.header()?.closingDate ?? '');
  readonly schemeEmdFee = computed(() => this.header()?.emdFee ?? '');
  readonly schemeProcessFee = computed(() => this.header()?.processFee ?? '');
  readonly schemeDescription = computed(() => this.header()?.description ?? '');

  // ---- Questions (Configure EOI custom fields) --------------------------------------------------

  readonly schemeCustomFields = computed<EoiCustomField[]>(() => this.application()?.customFields ?? []);
  readonly hasCustomFields = computed(() => this.schemeCustomFields().length > 0);
  readonly customFieldAnswers = signal<Record<string, EoiAnswerValue>>({});
  /** The backend's messages for the questions, by field key (`_form` for a general message). */
  readonly customFieldErrors = signal<Record<string, string>>({});
  readonly savingAnswers = signal<boolean>(false);

  // ---- EOI Form built-in sections (proposal details) -------------------------------------------

  /** What the applicant is editing; loaded from `application.proposalDetails` when the wizard opens. */
  readonly proposal = signal<ProposalForm>(emptyProposal());
  /** Messages by the backend's field path (`financials[1].skillTurnover`); `_form` for a general message. */
  readonly proposalErrors = signal<ProposalErrors>({});
  /** District and sector names from the masters read with the OTR form (empty: the fields become free text). */
  readonly districtOptions = computed(() => uniqueNames(this.otrApi.lookups?.().districts ?? []));
  readonly sectorOptions = computed(() => uniqueNames(this.otrApi.lookups?.().sectors ?? []));

  // ---- Profile (OTR copy) ---------------------------------------------------------------------

  readonly profileRecords = computed<OtrRecords>(() => (this.application()?.profile ?? {}) as OtrRecords);

  readonly profileValues = computed<Record<string, OtrStepValues>>(() => {
    const form = this.otrForm();
    const records = this.profileRecords();
    if (!form) return {};
    return Object.fromEntries(formSteps(form).map(step => [step.key, initialStepValues(step, records[step.key])]));
  });

  readonly profileDocuments = computed<Record<string, OtrDocument>>(() => {
    const form = this.otrForm();
    return form ? documentsFrom(form, this.profileRecords()) : {};
  });

  /** The OTR in the shape the printed receipts use. */
  editableStep1: Step1OrgDetails = structuredClone(this.otrFormService.formData().step1);
  editableStep2: OfficerInCharge[] = structuredClone(this.otrFormService.formData().step2);
  editableStep3: Step3AuthorizedPerson = structuredClone(this.otrFormService.formData().step3);
  editableStep4: Step4BankDetails = structuredClone(this.otrFormService.formData().step4);
  /** Kept for the read-only profile section components. */
  readonly isEditingStep2 = signal<boolean>(false);

  // ---- Documents ------------------------------------------------------------------------------

  readonly applyDocuments = computed(() => splitApplyDocuments(this.application()?.documents ?? []));
  /** The application's documents in the shape the receipts use. */
  readonly eoiDocuments = computed<EoiDocumentItem[]>(() => toWizardDocuments(this.application()?.documents ?? []));
  readonly busyDocIds = signal<ReadonlySet<number>>(new Set());
  readonly docErrors = signal<Record<number, string>>({});

  /** What the backend still needs before the fee steps (profile, questions, mandatory documents). */
  readonly pendingBeforeFees = computed(() => pendingBeforeFees(this.application()));

  /** Statutory declaration on the preview step: the applicant ticks it; it is sent with Submit Application. */
  readonly declarationAgreed = signal<boolean>(false);

  // ---- Wizard steps ---------------------------------------------------------------------------

  // The EOI Form step always exists (its built-in sections), so the step numbers are fixed.
  readonly stepIndexProfile = 1;
  readonly stepIndexCustomFields = computed(() => 2);
  readonly stepIndexDocuments = computed(() => 3);
  readonly stepIndexPreview = computed(() => 4);
  readonly stepIndexProcFee = computed(() => 5);
  readonly stepIndexEmd = computed(() => 6);
  readonly stepIndexReceipts = computed(() => 7);

  readonly wizardSteps = computed<StepperStep[]>(() => [
    { label: 'Registration Profile' },
    { label: 'EOI Form' },
    { label: 'Upload Documents' },
    { label: 'Preview' },
    { label: 'Processing Fee' },
    { label: 'EMD Payment' },
    { label: 'Submission Receipt' }
  ]);

  /** From the backend's step status and fees, not from the step the applicant is on. */
  readonly completedWizardSteps = computed(() => completedApplySteps(this.application()));

  // ---- Fees (RPP) -----------------------------------------------------------------------------

  readonly processFee = computed<EoiPaymentFee | null>(() => this.application()?.processFee ?? null);
  readonly emd = computed(() => this.application()?.emd ?? null);

  /** Paid, or not payable for this EOI. */
  readonly procFeePaid = computed(() => !!this.processFee()?.done);
  readonly procFeeRequired = computed(() => !!this.processFee()?.required);
  readonly emdRequired = computed(() => !!this.emd()?.required);
  readonly emdExempted = computed(() => this.emd()?.mode === 'Exempted');
  readonly emdPaid = computed(() => this.emd()?.mode === 'Paid');
  readonly emdExemptionEligible = computed(() => !!this.emd()?.exemptionEligible);

  /** Redirecting to the gateway, confirming a payment or submitting. */
  readonly isProcPaying = signal<boolean>(false);
  readonly isPaymentProcessing = signal<boolean>(false);
  /** The backend's message for the fee step being shown. */
  readonly procFeeError = signal<string>('');
  readonly emdError = signal<string>('');
  readonly showProcFeeSuccessModal = signal<boolean>(false);
  readonly showEmdSuccessModal = signal<boolean>(false);
  readonly copiedRef = signal<boolean>(false);

  readonly numericProcessFee = computed(() => this.processFee()?.amount ?? this.header()?.processFeeAmount ?? 0);
  readonly numericEmdFee = computed(() => this.emd()?.amount ?? this.header()?.emdAmount ?? 0);
  readonly totalPayableAmount = computed(() => this.numericProcessFee() + (this.emdExempted() ? 0 : this.numericEmdFee()));
  readonly formattedProcessFee = computed(() => formatInr(this.numericProcessFee(), { fractionDigits: 2 }));
  readonly formattedEmdFee = computed(() => formatInr(this.numericEmdFee(), { fractionDigits: 2 }));
  readonly formattedTotalFee = computed(() => formatInr(this.totalPayableAmount(), { fractionDigits: 2 }));
  readonly processFeeInWords = computed(() => numberToIndianWords(this.numericProcessFee()));
  readonly emdFeeInWords = computed(() => numberToIndianWords(this.numericEmdFee()));

  /** Receipt values, all from the backend. */
  readonly eoiApplicationId = computed(() => this.application()?.applicationNo ?? '');
  readonly procPaymentRef = computed(() => this.processFee()?.prn ?? '-');
  readonly procFeeDate = computed(() => formatDateTime(this.processFee()?.paidAt) || '-');
  readonly emdPaymentRef = computed(() => (this.emdExempted() ? 'Exempted' : this.emd()?.prn ?? '-'));
  readonly emdPaidDate = computed(() => (this.emdExempted() ? '-' : formatDateTime(this.emd()?.paidAt) || '-'));
  readonly submissionTimestamp = computed(() => formatDateTime(this.application()?.submittedAt) || '-');

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.recheckTimer) clearTimeout(this.recheckTimer);
    });
    // Opened from the EOI detail page with ?eoiId=<id>. RPP's return adds payment / prn / result.
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe(params => {
      this.isEditQuery.set(params['edit'] === '1');
      if (params['refNo']) this.schemeRefNo.set(params['refNo']);
      const eoiId = Number(params['eoiId']);
      const returned = paymentReturnFrom(params);
      if (Number.isInteger(eoiId) && eoiId > 0) {
        if (this.application()?.notice.id !== eoiId) this.openApplication(eoiId, returned);
        else if (returned) this.handlePaymentReturn(returned);
      } else if (returned) {
        this.loadError.set(returned.message || 'The payment response could not be matched to an application. Open your application again from Apply for EOI.');
      } else {
        this.loadError.set('Open the EOI from Apply for EOI and choose "Apply for EOI" to start your application.');
      }
    });
  }

  /** Starts or resumes the application, and reads the OTR form definition the profile is shown with. */
  openApplication(eoiId: number, returned: PaymentReturn | null = null): void {
    this.loading.set(true);
    this.loadError.set('');
    const otrForm$: Observable<OtrFormDef | null> = this.otrApi.load().pipe(
      switchMap(({ form }) => of(form)),
      catchError(() => of(null))
    );
    forkJoin({ app: this.api.start(eoiId), form: otrForm$ })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ app, form }) => {
          this.otrForm.set(form);
          this.applyServerApplication(app);
          this.customFieldAnswers.set(initialAnswers(app.customFields ?? [], app.dynamicAnswers));
          this.proposal.set(proposalForm(app.proposalDetails));
          this.proposalErrors.set({});
          this.declarationAgreed.set(
            this.isSubmittedEditMode()
              ? false
              : app.declarationAccepted || this.storage.getSessionItem<boolean>(DECLARATION_KEY(app.id)) === true
          );
          this.syncProfileModels();
          this.loading.set(false);
          this.currentStep.set(this.resumeStep(app));
          if (returned) this.handlePaymentReturn(returned);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.loadError.set(errorText(error, 'Your application could not be opened. Please try again.'));
        }
      });
  }

  /** Where a reopened application continues: preview-only when editing a submitted application (`edit=1`), receipts otherwise once submitted, or EMD once fee is paid. */
  private resumeStep(app: EoiApplication): number {
    if (app.status !== 'Draft') {
      return this.isEditQuery() || this.route.snapshot.queryParamMap.get('edit') === '1'
        ? this.stepIndexPreview()
        : this.stepIndexReceipts();
    }
    if (app.processFee.done && app.processFee.required && pendingBeforeFees(app).length === 0) return this.stepIndexEmd();
    return 1;
  }

  /** Keeps the backend's latest copy of the application (every apply call answers with it). */
  private applyServerApplication(app: EoiApplication): void {
    this.application.set(app);
    this.schemeRefNo.set(app.notice.refNo);
  }

  /** The printed receipts read the profile from the OTR models filled by the OTR service. */
  private syncProfileModels(): void {
    const data = this.otrFormService.formData();
    this.editableStep1 = structuredClone(data.step1);
    this.editableStep2 = structuredClone(data.step2);
    this.editableStep3 = structuredClone(data.step3);
    this.editableStep4 = structuredClone(data.step4);
  }

  goToStep(step: number): void {
    if (step < 1 || step > this.wizardSteps().length) return;
    this.currentStep.set(step);
    scrollPageToTop();
  }

  /** The profile is locked to the OTR, so leaving the step saves nothing. */
  saveAndProceedToDocuments(): void {
    this.goToStep(this.stepIndexCustomFields());
  }

  // ---- Step: Scheme Proposal Details ---------------------------------------------------------

  updateCustomAnswer(fieldKey: string, value: EoiAnswerValue): void {
    this.customFieldAnswers.update(curr => ({ ...curr, [fieldKey]: value }));
    const field = this.schemeCustomFields().find(f => f.key === fieldKey);
    const err = field
      ? validateFormFieldInput(
          { key: field.key, label: field.label, type: field.type, required: field.mandatory, validation: field.validation },
          value
        )
      : undefined;
    this.customFieldErrors.update(curr => {
      const next = { ...curr };
      if (err) next[fieldKey] = err;
      else delete next[fieldKey];
      return next;
    });
  }

  // ---- Step: EOI Form, built-in sections (proposal details) ----------------------------------

  updateProposalField(section: ProposalSection, key: string, value: unknown): void {
    this.proposal.update(p => ({ ...p, [section]: { ...p[section], [key]: value } }));
    this.clearProposalError(`${section}.${key}`);
  }

  updateProposalRow(list: ProposalRowList | 'financials', index: number, key: string, value: unknown): void {
    this.proposal.update(p => ({
      ...p,
      [list]: (p[list] as object[]).map((row, i) => (i === index ? { ...row, [key]: value } : row))
    }));
    this.clearProposalError(`${list}[${index}].${key}`);
  }

  addProposalRow(list: ProposalRowList): void {
    if (this.proposal()[list].length >= MAX_ROWS) return;
    this.proposal.update(p => ({ ...p, [list]: [...p[list], ROW_FACTORIES[list]()] }));
    this.proposalErrors.update(e => withoutListErrors(e, list));
  }

  removeProposalRow(list: ProposalRowList, index: number): void {
    this.proposal.update(p => ({ ...p, [list]: (p[list] as object[]).filter((_, i) => i !== index) }));
    this.proposalErrors.update(e => withoutListErrors(e, list));
  }

  /** The placement row whose proof is being uploaded (index), for the button's loader. */
  readonly uploadingProof = signal<number | null>(null);

  /** Uploads the supporting proof of a training & placement row; its id is kept in the row and saved with the form. */
  uploadPlacementProof(index: number, file: File): void {
    const app = this.application();
    if (!app || this.uploadingProof() !== null) return;
    const path = `trainingPlacements[${index}].proofDocumentId`;
    this.uploadingProof.set(index);
    this.api
      .uploadProposalFile(app.id, file, `Placement proof, row ${index + 1}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.uploadingProof.set(null);
          this.proposal.update(p => ({
            ...p,
            trainingPlacements: p.trainingPlacements.map((row, i) =>
              i === index ? { ...row, proofDocumentId: saved.documentId, proofFileName: saved.fileName } : row)
          }));
          this.clearProposalError(path);
        },
        error: (error: unknown) => {
          this.uploadingProof.set(null);
          this.proposalErrors.update(e => ({ ...e, [path]: errorText(error, 'The file could not be uploaded.') }));
        }
      });
  }

  removePlacementProof(index: number): void {
    this.proposal.update(p => ({
      ...p,
      trainingPlacements: p.trainingPlacements.map((row, i) => (i === index ? { ...row, proofDocumentId: null, proofFileName: null } : row))
    }));
  }

  /** A file of the EOI Form by its document id (the Preview's proof links). */
  viewProposalFile(documentId: number): void {
    const app = this.application();
    if (!app) return;
    this.api
      .documentBlob(app.id, documentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: blob => this.openBlob(blob), error: () => this.notifications?.error('The file could not be opened.') });
  }

  viewPlacementProof(index: number): void {
    const app = this.application();
    const docId = this.proposal().trainingPlacements[index]?.proofDocumentId;
    if (!app || !docId) return;
    this.api
      .documentBlob(app.id, docId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => this.openBlob(blob),
        error: (error: unknown) =>
          this.proposalErrors.update(e => ({ ...e, [`trainingPlacements[${index}].proofDocumentId`]: errorText(error, 'The file could not be opened.') }))
      });
  }

  private clearProposalError(path: string): void {
    const errors = this.proposalErrors();
    if (!errors[path] && !errors['_form']) return;
    this.proposalErrors.update(curr => {
      const next = { ...curr };
      delete next[path];
      delete next['_form'];
      return next;
    });
  }

  /**
   * Next on the EOI Form: checks the built-in sections here (same rules as the backend), saves them complete,
   * then saves the answers to the EOI's questions; the wizard moves on only when both are accepted.
   */
  saveEoiFormAndProceed(): void {
    const app = this.application();
    if (!app || this.savingAnswers()) return;
    this.customFieldErrors.set({});
    const clientErrors = validateProposal(this.proposal(), true);
    if (Object.keys(clientErrors).length) {
      this.proposalErrors.set({ ...clientErrors, _form: 'Some details are missing or not valid. Correct the highlighted fields.' });
      return;
    }
    if (this.hasCustomFields()) {
      const answers = this.customFieldAnswers();
      const customErrors: Record<string, string> = {};
      for (const field of this.schemeCustomFields()) {
        const err = validateFormFieldInput(
          { key: field.key, label: field.label, type: field.type, required: field.mandatory, validation: field.validation },
          answers[field.key]
        );
        if (err) customErrors[field.key] = err;
      }
      if (Object.keys(customErrors).length > 0) {
        this.customFieldErrors.set(customErrors);
        return;
      }
    }
    this.proposalErrors.set({});
    this.savingAnswers.set(true);
    let stage: 'proposal' | 'answers' = 'proposal';
    this.api
      .saveProposalDetails(app.id, toProposalRequest(this.proposal()), true)
      .pipe(
        switchMap(saved => {
          this.applyServerApplication(saved);
          if (!this.hasCustomFields()) return of(saved);
          stage = 'answers';
          return this.api.saveAnswers(app.id, this.customFieldAnswers(), true);
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: saved => {
          this.savingAnswers.set(false);
          this.applyServerApplication(saved);
          this.goToStep(this.stepIndexDocuments());
        },
        error: (error: unknown) => {
          this.savingAnswers.set(false);
          if (stage === 'proposal') {
            const byField = proposalErrorsFrom(error);
            this.proposalErrors.set(
              Object.keys(byField).length
                ? { _form: 'Some details are missing or not valid. Correct the highlighted fields.', ...byField }
                : { _form: errorText(error, 'The EOI Form could not be saved. Please try again.') }
            );
            return;
          }
          const byField = answerErrors(error);
          this.customFieldErrors.set(
            Object.keys(byField).length ? byField : { _form: errorText(error, 'Your answers could not be saved. Please try again.') }
          );
        }
      });
  }

  /** Back on the EOI Form: keeps what was typed as a draft (complete=false) when it passes the draft rules. */
  saveEoiFormDraftAndGoBack(): void {
    const app = this.application();
    this.goToStep(this.stepIndexProfile);
    if (!app || app.status !== 'Draft' || Object.keys(validateProposal(this.proposal(), false)).length) return;
    this.api
      .saveProposalDetails(app.id, toProposalRequest(this.proposal()), false)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: saved => this.applyServerApplication(saved), error: () => undefined });
  }

  // ---- Step: Upload Documents ----------------------------------------------------------------

  uploadApplyDocument(doc: EoiApplyDocument, file: File): void {
    this.runDocumentCall(doc, app => this.api.uploadDocument(app.id, doc.requiredDocumentId as number, file));
  }

  removeApplyDocument(doc: EoiApplyDocument): void {
    this.runDocumentCall(doc, app => this.api.deleteDocument(app.id, doc.requiredDocumentId as number));
  }

  /** Saves the comment when the applicant leaves the field (only when it changed). */
  saveApplyComment(doc: EoiApplyDocument, comment: string): void {
    const next = comment.trim();
    if (next === (doc.comment ?? '').trim()) return;
    this.runDocumentCall(doc, app => this.api.setComment(app.id, doc.requiredDocumentId as number, next));
  }

  viewApplyDocument(doc: EoiApplyDocument): void {
    const staged = this.stagedReplacementFor(doc);
    if (staged) {
      this.openBlob(staged);
      return;
    }
    const app = this.application();
    if (!app || doc.documentId === null) return;
    this.api
      .documentBlob(app.id, doc.documentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => this.openBlob(blob),
        error: (error: unknown) => this.setDocError(doc, errorText(error, 'The document could not be opened.'))
      });
  }

  /** A document uploaded in the OTR, shown on the profile step (or its staged / EOI-specific replacement). */
  viewProfileDocument(fieldKey: string): void {
    const staged = this.pendingProfileReplacements()[fieldKey];
    if (staged) {
      this.openBlob(staged);
      return;
    }
    const form = this.otrForm();
    const field = form ? formSteps(form).flatMap(stepFields).find(f => f.key === fieldKey) : undefined;
    const step = form ? stepOfField(form, fieldKey) : undefined;
    const app = this.application();
    if (app && step) {
      const record = this.profileRecords()[step.key];
      const replacedDocId = Number(record?.[`${documentBase(fieldKey)}DocumentId`]);
      if (Number.isInteger(replacedDocId) && replacedDocId > 0) {
        this.viewProposalFile(replacedDocId);
        return;
      }
    }
    if (!field?.documentType) return;
    const doc = form ? documentsFrom(form, this.profileRecords())[field.key] : undefined;
    this.otrApi
      .openDocumentInNewTab(field.documentType, doc?.fileName)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: (error: unknown) =>
          this.notifications?.error(errorText(error, 'The document file could not be opened.'))
      });
  }

  isDocBusy(doc: EoiApplyDocument): boolean {
    return doc.requiredDocumentId !== null && this.busyDocIds().has(doc.requiredDocumentId);
  }

  // ---- Post-submission Preview-Only Document Replacement (edit=1) ----------------------------

  stagedReplacementFor(doc: EoiApplyDocument): File | null {
    return doc.requiredDocumentId === null ? null : this.pendingReplacements()[doc.requiredDocumentId] ?? null;
  }

  stageDocumentReplacement(doc: EoiApplyDocument, file: File): void {
    const id = doc.requiredDocumentId;
    if (id === null || this.savingSubmittedEdit()) return;
    this.editSaveError.set('');
    this.editCompletedMessage.set('');

    const allowed = (doc.allowedExtensions ?? []).map(ext => ext.toLowerCase());
    if (allowed.length > 0) {
      const dot = file.name.lastIndexOf('.');
      const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
      if (!allowed.includes(ext)) {
        this.setDocError(doc, `Unsupported file format. Allowed: ${allowed.map(e => e.replace(/^\./, '').toUpperCase()).join(', ')}.`);
        return;
      }
    }
    const maxBytes = (doc.maxFileSizeMb || 25) * 1024 * 1024;
    if (file.size > maxBytes) {
      this.setDocError(doc, `File size exceeds the ${doc.maxFileSizeMb || 25} MB limit.`);
      return;
    }

    this.setDocError(doc, '');
    this.pendingReplacements.update(curr => ({ ...curr, [id]: file }));
  }

  clearStagedReplacement(doc: EoiApplyDocument): void {
    const id = doc.requiredDocumentId;
    if (id === null || this.savingSubmittedEdit()) return;
    this.setDocError(doc, '');
    this.pendingReplacements.update(curr => {
      if (!(id in curr)) return curr;
      const next = { ...curr };
      delete next[id];
      return next;
    });
  }

  stageProfileDocumentReplacement(fieldKey: string, file: File): void {
    if (this.savingSubmittedEdit()) return;
    this.editSaveError.set('');
    this.editCompletedMessage.set('');

    const form = this.otrForm();
    const field = form ? formSteps(form).flatMap(stepFields).find(f => f.key === fieldKey) : undefined;
    const rawAccept = (field?.accept ?? '.pdf,.jpg,.jpeg,.png')
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(s => s.startsWith('.'));
    const allowed = rawAccept.length > 0 ? rawAccept : ['.pdf', '.jpg', '.jpeg', '.png'];
    const dot = file.name.lastIndexOf('.');
    const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
    if (!allowed.includes(ext)) {
      this.profileDocErrors.update(curr => ({
        ...curr,
        [fieldKey]: `Unsupported file format. Allowed: ${allowed.map(e => e.replace(/^\./, '').toUpperCase()).join(', ')}.`
      }));
      return;
    }
    const maxMb = field?.maxSizeMb || 25;
    if (file.size > maxMb * 1024 * 1024) {
      this.profileDocErrors.update(curr => ({ ...curr, [fieldKey]: `File size exceeds the ${maxMb} MB limit.` }));
      return;
    }

    this.profileDocErrors.update(curr => {
      if (!(fieldKey in curr)) return curr;
      const next = { ...curr };
      delete next[fieldKey];
      return next;
    });
    this.pendingProfileReplacements.update(curr => ({ ...curr, [fieldKey]: file }));
  }

  clearStagedProfileReplacement(fieldKey: string): void {
    if (this.savingSubmittedEdit()) return;
    this.profileDocErrors.update(curr => {
      if (!(fieldKey in curr)) return curr;
      const next = { ...curr };
      delete next[fieldKey];
      return next;
    });
    this.pendingProfileReplacements.update(curr => {
      if (!(fieldKey in curr)) return curr;
      const next = { ...curr };
      delete next[fieldKey];
      return next;
    });
  }

  /** Uploads every staged replacement file (EOI documents + profile documents), then records 1 completed edit attempt on the backend. */
  saveSubmittedEdit(): void {
    const app = this.application();
    const docEntries = Object.entries(this.pendingReplacements()).map(([id, file]) => ({
      kind: 'required' as const,
      requiredDocumentId: Number(id),
      file
    }));
    const form = this.otrForm();
    const profileEntries = Object.entries(this.pendingProfileReplacements())
      .map(([fieldKey, file]) => {
        const step = form ? stepOfField(form, fieldKey) : undefined;
        const field = step ? stepFields(step).find(f => f.key === fieldKey) : undefined;
        return step
          ? {
              kind: 'profile' as const,
              stepKey: step.key,
              fieldBase: documentBase(fieldKey),
              label: field?.label ?? fieldKey,
              file
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const allUploads = [...docEntries, ...profileEntries];
    if (!app || this.savingSubmittedEdit() || allUploads.length === 0) return;
    if (!this.declarationAgreed()) {
      this.editSaveError.set('Please tick the Statutory Self-Declaration & Undertaking checkbox before saving.');
      return;
    }

    this.savingSubmittedEdit.set(true);
    this.editSaveError.set('');
    this.editCompletedMessage.set('');

    from(allUploads)
      .pipe(
        concatMap(item =>
          item.kind === 'required'
            ? this.api.uploadDocument(app.id, item.requiredDocumentId, item.file)
            : this.api.uploadProfileDocument(app.id, item.stepKey, item.fieldBase, item.label, item.file)
        ),
        last(),
        switchMap(() => this.api.completeEdit(app.id)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: saved => {
          this.savingSubmittedEdit.set(false);
          this.applyServerApplication(saved);
          this.pendingReplacements.set({});
          this.pendingProfileReplacements.set({});
          this.declarationAgreed.set(false);
          const used = saved.editCount ?? this.editCount();
          const max = saved.maxEdits ?? this.maxEdits();
          const left = Math.max(0, max - used);
          const closing = this.schemeClosingDate();
          const message =
            left > 0
              ? `1 edit attempt is over — Edit ${used} of ${max} completed successfully. You have ${left} edit attempt${left === 1 ? '' : 's'} remaining${closing ? ` before ${closing}` : ''}.`
              : `1 edit attempt is over — All ${max} of ${max} edit attempts have been used. No further edits are allowed for this application.`;
          this.editCompletedMessage.set(message);
          this.notifications?.success(message);
        },
        error: (error: unknown) => {
          this.savingSubmittedEdit.set(false);
          this.editSaveError.set(errorText(error, 'Your document changes could not be saved. Please try again.'));
        }
      });
  }

  private runDocumentCall(doc: EoiApplyDocument, call: (app: EoiApplication) => Observable<EoiApplication>): void {
    const app = this.application();
    const id = doc.requiredDocumentId;
    if (!app || id === null || this.busyDocIds().has(id)) return;
    this.busyDocIds.update(s => new Set(s).add(id));
    this.setDocError(doc, '');
    const done = () =>
      this.busyDocIds.update(s => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    call(app)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          done();
          this.applyServerApplication(saved);
        },
        error: (error: unknown) => {
          done();
          this.setDocError(doc, errorText(error, 'The document could not be saved. Please try again.'));
        }
      });
  }

  private setDocError(doc: EoiApplyDocument, message: string): void {
    const id = doc.requiredDocumentId;
    if (id === null) return;
    this.docErrors.update(curr => {
      const next = { ...curr };
      if (message) next[id] = message;
      else delete next[id];
      return next;
    });
  }

  // ---- Step: Processing Fee (RPP) ------------------------------------------------------------

  /** Pays the processing fee on RPP (the browser leaves for the gateway), or moves on when none is payable. */
  payProcessingFeeAndProceed(): void {
    const app = this.application();
    if (!app || this.isProcPaying()) return;
    if (this.procFeePaid()) {
      this.goToStep(this.stepIndexEmd());
      return;
    }
    this.procFeeError.set('');
    this.redirectToGateway(app, 'process-fee', this.isProcPaying, this.procFeeError);
  }

  /**
   * Records a processing fee payment made on RPP. Without a PRN the backend finds the payment made for this
   * application (and asks RPP for its status when the gateway's return was not processed).
   */
  confirmProcessFee(prn: string | null = null): void {
    const app = this.application();
    if (!app || this.isProcPaying()) return;
    this.isProcPaying.set(true);
    this.procFeeError.set('');
    this.api
      .confirmProcessFee(app.id, prn)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.isProcPaying.set(false);
          this.applyServerApplication(saved);
          this.showProcFeeSuccessModal.set(true);
        },
        error: (error: unknown) => {
          this.isProcPaying.set(false);
          const message = errorText(error, 'The processing fee payment could not be confirmed.');
          this.procFeeError.set(message);
          if (isAwaitingBank(message)) this.scheduleRecheck(() => this.confirmProcessFee(prn));
        }
      });
  }

  /** How many times a payment the bank has not confirmed yet is checked again automatically. */
  private recheckCount = 0;
  private recheckTimer: ReturnType<typeof setTimeout> | null = null;

  /** RPP takes up to 10 minutes to settle a payment: check again every 30 s, for up to 10 minutes. */
  private scheduleRecheck(check: () => void): void {
    if (this.recheckTimer || this.recheckCount >= PENDING_RECHECKS) return;
    this.recheckCount++;
    this.recheckTimer = setTimeout(() => {
      this.recheckTimer = null;
      check();
    }, PENDING_RECHECK_MS);
  }

  // ---- Step: EMD (RPP / MSME exemption) and Submit -------------------------------------------

  /** Pays the EMD on RPP (the browser leaves for the gateway). */
  payEmd(): void {
    const app = this.application();
    if (!app || this.isPaymentProcessing()) return;
    if (this.emdPaid() || !this.emdRequired()) {
      this.submitApplication();
      return;
    }
    this.emdError.set('');
    const go = () => this.redirectToGateway(app, 'emd', this.isPaymentProcessing, this.emdError);
    // A claimed exemption is withdrawn first, so the backend accepts the payment.
    if (this.emdExempted()) {
      this.isPaymentProcessing.set(true);
      this.api.setEmd(app.id, 'none').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: saved => {
          this.applyServerApplication(saved);
          this.isPaymentProcessing.set(false);
          go();
        },
        error: (error: unknown) => {
          this.isPaymentProcessing.set(false);
          this.emdError.set(errorText(error, 'The EMD could not be updated.'));
        }
      });
    } else {
      go();
    }
  }

  /** Records the EMD payment made on RPP, then submits the application. */
  confirmEmd(prn: string | null = null): void {
    this.runEmdThenSubmit(app => this.api.setEmd(app.id, 'payment', prn), 'The EMD payment could not be confirmed.', () => this.confirmEmd(prn));
  }

  /** Claims the MSME / Udyam exemption (the backend checks the Udyam number in the profile), then submits. */
  claimExemptionAndSubmit(): void {
    this.runEmdThenSubmit(app => this.api.setEmd(app.id, 'exemption'), 'The EMD exemption could not be applied.');
  }

  /** POST .../submit with the declaration; the backend checks that the application is complete. */
  submitApplication(): void {
    const app = this.application();
    if (!app || this.isPaymentProcessing()) return;
    this.emdError.set('');
    this.isPaymentProcessing.set(true);
    this.submit(app);
  }

  private runEmdThenSubmit(call: (app: EoiApplication) => Observable<EoiApplication>, fallback: string, recheck?: () => void): void {
    const app = this.application();
    if (!app || this.isPaymentProcessing()) return;
    this.isPaymentProcessing.set(true);
    this.emdError.set('');
    call(app)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.applyServerApplication(saved);
          this.submit(saved);
        },
        error: (error: unknown) => {
          this.isPaymentProcessing.set(false);
          const message = errorText(error, fallback);
          this.emdError.set(message);
          if (recheck && isAwaitingBank(message)) this.scheduleRecheck(recheck);
        }
      });
  }

  private submit(app: EoiApplication): void {
    if (!this.declarationAgreed()) {
      this.isPaymentProcessing.set(false);
      this.emdError.set('Accept the declaration on the Preview step, then submit your application.');
      return;
    }
    this.api
      .submit(app.id, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: saved => {
          this.isPaymentProcessing.set(false);
          this.applyServerApplication(saved);
          this.storage.removeSessionItem(DECLARATION_KEY(app.id));
          this.notifications?.success(
            `Congratulations! Application ${saved.applicationNo || app.applicationNo} submitted successfully.`
          );
          this.portalNotifications?.refresh();
          this.showEmdSuccessModal.set(true);
        },
        error: (error: unknown) => {
          this.isPaymentProcessing.set(false);
          this.emdError.set(errorText(error, 'Your application could not be submitted. Please try again.'));
        }
      });
  }

  closeProcFeeSuccessModal(): void {
    this.showProcFeeSuccessModal.set(false);
    this.goToStep(this.stepIndexEmd());
  }

  closeSuccessModalAndGoToStep6(): void {
    this.showEmdSuccessModal.set(false);
    this.goToStep(this.stepIndexReceipts());
  }

  // ---- RPP --------------------------------------------------------------------------------------

  /** POST .../payments/{fee}/initiate, then posts the returned form to RPP. RPP returns to the wizard. */
  private redirectToGateway(app: EoiApplication, fee: 'process-fee' | 'emd', busy: WritableSignal<boolean>, error: WritableSignal<string>): void {
    busy.set(true);
    this.api
      .initiatePayment(app.id, fee)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: payment => postToGateway(payment.targetUrl, payment.formFields),
        error: (e: unknown) => {
          busy.set(false);
          error.set(errorText(e, 'The payment could not be started. Please try again.'));
        }
      });
  }

  /** The wizard was reopened by RPP's return: record the fee (or show why it failed) and clean the URL. */
  private handlePaymentReturn(returned: PaymentReturn): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { payment: null, prn: null, result: null, message: null },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
    const ok = returned.result === 'success' || returned.result === 'pending' || returned.result === 'unknown';
    if (returned.fee === 'process-fee') {
      this.goToStep(this.stepIndexProcFee());
      if (this.procFeePaid()) return;
      if (ok) this.confirmProcessFee(returned.prn);
      else this.procFeeError.set(returned.message || `The payment was ${returned.result}. You can try again.`);
    } else if (returned.fee === 'emd') {
      this.goToStep(this.stepIndexEmd());
      if (this.submitted()) {
        this.goToStep(this.stepIndexReceipts());
        return;
      }
      if (this.emdPaid()) this.submitApplication();
      else if (ok) this.confirmEmd(returned.prn);
      else this.emdError.set(returned.message || `The payment was ${returned.result}. You can try again.`);
    }
  }

  // ---- Receipts ---------------------------------------------------------------------------------

  private receiptData(): SchemeReceiptData {
    const pf = this.processFee();
    const emd = this.emd();
    const records = this.profileRecords() as Record<string, Record<string, unknown> | undefined>;
    const orgRec = records['organisation'] ?? {};
    const authRec = records['authorized-person'] ?? records['authorizedPerson'] ?? {};
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
    const org: Step1OrgDetails = {
      ...this.editableStep1,
      fullName: this.editableStep1.fullName || text(orgRec['fullName']) || text(orgRec['organisationName']) || text(orgRec['organizationName']),
      registrationNumber: this.editableStep1.registrationNumber || text(orgRec['registrationNumber']) || this.application()?.otrReferenceNo || '',
      companyPan: this.editableStep1.companyPan || text(orgRec['companyPan']) || text(orgRec['pan']),
      gstin: this.editableStep1.gstin || text(orgRec['gstin'])
    };
    const signatory: Step3AuthorizedPerson = {
      ...this.editableStep3,
      name: this.editableStep3.name || text(authRec['name']) || text(authRec['fullName']),
      designation: this.editableStep3.designation || text(authRec['designation']),
      mobileNo: this.editableStep3.mobileNo || text(authRec['mobileNo']) || text(authRec['mobile']),
      emailId: this.editableStep3.emailId || text(authRec['emailId']) || text(authRec['email'])
    };
    return {
      applicationNo: this.eoiApplicationId(),
      schemeTitle: this.schemeTitle(),
      schemeName: this.schemeName(),
      schemeRefNo: this.schemeRefNo(),
      submissionTimestamp: this.submissionTimestamp(),
      processFeeRequired: this.procFeeRequired(),
      procFeeDate: this.procFeeDate(),
      procFeePrn: pf?.prn ?? '-',
      procFeeTxnId: pf?.rppTxnId ?? '-',
      procPaymentModeLabel: paymentModeText(pf),
      numericProcessFee: this.numericProcessFee(),
      formattedProcessFee: this.formattedProcessFee(),
      processFeeInWords: this.processFeeInWords(),
      emdRequired: this.emdRequired(),
      emdExempted: this.emdExempted(),
      udyamNumber: emd?.udyamNumber ?? '',
      emdPrn: emd?.prn ?? '-',
      emdTxnId: emd?.rppTxnId ?? '-',
      emdPaidDate: this.emdPaidDate(),
      emdPaymentModeLabel: paymentModeText(emd),
      numericEmdFee: this.numericEmdFee(),
      formattedEmdFee: this.formattedEmdFee(),
      emdFeeInWords: this.emdFeeInWords(),
      formattedTotalFee: this.formattedTotalFee(),
      org,
      signatory,
      documents: this.eoiDocuments()
    };
  }

  downloadProcessingFeeReceipt(): void {
    this.receipts.downloadProcessingFeeReceipt(this.receiptData());
  }

  downloadAcknowledgmentReceipt(): void {
    this.receipts.downloadAcknowledgmentReceipt(this.receiptData());
  }

  downloadEmdReceipt(): void {
    this.receipts.downloadEmdReceipt(this.receiptData());
  }

  downloadProposalApplication(): void {
    this.receipts.downloadProposalApplication(this.receiptData());
  }

  downloadAllReceipts(): void {
    this.downloadAcknowledgmentReceipt();
    if (this.emdRequired()) setTimeout(() => this.downloadEmdReceipt(), 300);
    if (this.procFeeRequired()) setTimeout(() => this.downloadProcessingFeeReceipt(), 600);
  }

  copyRef(): void {
    const id = this.eoiApplicationId();
    void navigator?.clipboard?.writeText(id).catch(() => undefined);
    this.copiedRef.set(true);
    setTimeout(() => this.copiedRef.set(false), 3000);
  }

  goToTenderStatus(): void {
    this.showEmdSuccessModal.set(false);
    const rawReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (rawReturnUrl) {
      // Normalize any legacy `/eoi-status` returnUrl to the actual `/tender-status` route so it never falls through to landing.
      const normalized = rawReturnUrl.replace(/^\/eoi-status(?=[/?#]|$)/, '/tender-status');
      void this.router.navigateByUrl(normalized);
    } else {
      const id = this.application()?.id;
      void this.router.navigate(['/tender-status'], id ? { queryParams: { applicationId: id } } : {});
    }
  }

  printReceipt(): void {
    window.print();
  }

  private openBlob(blob: Blob): void {
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
