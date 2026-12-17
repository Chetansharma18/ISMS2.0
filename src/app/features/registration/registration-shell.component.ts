// ui-guard-allow: page-frame - the registration wizard has its own stepper layout
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, concatMap, finalize, from, map, of, switchMap, tap, throwError, toArray } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ApiError } from '../../core/http/api-error';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { NotificationService } from '../../core/services/notification.service';
import { MemoryStoreService } from '../../core/services/memory-store.service';
import {
  ActionModalComponent,
  ButtonComponent,
  EmptyStateComponent,
  IconComponent,
  InputDirective,
  LoaderComponent,
  StepperComponent,
  StepperStep
} from '../../shared';
import {
  OTR_GENERAL_ERRORS,
  OtrDocument,
  OtrErrorMap,
  OtrFieldDef,
  OtrFormDef,
  OtrRecords,
  OtrSectionDef,
  OtrStepDef,
  OtrStepRecord,
  OtrStepValues,
  OtrUpdateLogDto,
  OtrValue
} from './models/otr-api.model';
import {
  OTR_STEP_KEYS,
  currentStepNumber,
  documentsFrom,
  dynamicFieldErrors,
  fieldError,
  firstStepWithErrors,
  formSteps,
  initialStepValues,
  isFieldVisible,
  hasSavedStep,
  isSubmitted,
  mapFieldErrors,
  mergeStepValues,
  referenceNumber,
  savedStepNumbers,
  setStepValue,
  stepDocumentErrors,
  stepFields,
  stepOfField,
  stepPayloadChanged,
  toStepPayload
} from './otr-form.util';
import { OtrFieldComponent } from './parts/otr-field.component';
import { OtrUpdateHistoryComponent } from './parts/otr-update-history.component';
import { OtrReviewComponent } from './parts/otr-review.component';
import { OtrFormService } from './services/otr-form.service';
import { OtrPdfService } from './services/otr-pdf.service';
import { OtrRegistrationService } from './services/otr-registration.service';

interface SectionView {
  section: OtrSectionDef;
  /** Group heading, shown above the first section of a group. */
  groupTitle?: string;
  fields: OtrFieldDef[];
}

type SavingState = 'next' | 'draft' | 'submit' | null;

class PendingUploadError {
  constructor(
    readonly fieldKey: string,
    readonly causeError: unknown
  ) {}
}

interface OtrLocalDraft {
  editMode: boolean;
  steps: Record<string, OtrStepValues>;
  declarationAccepted?: boolean;
  savedAt: string;
}

const OTR_DRAFT_KEY_PREFIX = 'isms_otr_local_draft';

const STEP_PERMISSION_TABLE: Record<string, string> = {
  organisation: 'OtrMeOrganisation',
  'authorized-person': 'OtrMeAuthorizedPerson',
  'bank-details': 'OtrMeBankDetails'
};

/**
 * Organization Registration Form. The steps, fields, labels, required markers and sections
 * come from the backend (GET /otr/form), each step is saved to its own endpoint and every check is the backend's:
 * its messages are shown under the fields they belong to. Dropdown lists and show / hide rules are display
 * settings (otr-step-layout.ts).
 */
@Component({
  selector: 'app-registration-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionModalComponent,
    ButtonComponent,
    EmptyStateComponent,
    IconComponent,
    InputDirective,
    LoaderComponent,
    StepperComponent,
    OtrFieldComponent,
    OtrReviewComponent,
    OtrUpdateHistoryComponent
  ],
  template: `
    <div class="min-h-screen bg-white flex flex-col justify-between selection:bg-[#0B2A6B] selection:text-white">
      <main class="flex-1 w-full px-4 sm:px-5 lg:px-6 py-4 sm:py-5">

        <div class="mb-5 space-y-3">
          <div class="flex items-center justify-between gap-3">
            <button appButton variant="outline" size="sm" type="button" (click)="goBack()">
              <app-icon name="back" />
              <span>Back</span>
            </button>
            @if (!loading() && !loadError() && hasSavedSteps() && canViewHistory()) {
              <button appButton variant="outline" size="sm" type="button" (click)="openHistory()">
                <app-icon name="clock" />
                <span>Change History</span>
              </button>
            }
          </div>
<<<<<<< HEAD
          <h1 class="text-2xl sm:text-[28px] font-bold text-[#7C0E44] tracking-tight">
=======
          <h1 class="text-2xl sm:text-[28px] font-bold text-[#0B2A6B] tracking-tight m-0">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            {{ form()?.title ?? 'Organization Registration' }}
          </h1>
          @if (form(); as f) {
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
              @if (isSubmittedState() && editMode()) {
                @if (activeStepDef()?.kind === 'form' && readOnly()) {
                  This section is read-only for your role.
                } @else {
                  Editing your saved registration details. Changes require a reason and are recorded in the change history.
                }
                @if (referenceNo(); as ref) {
                  Reference number: <span class="font-semibold text-navy tabular-nums">{{ ref }}</span>
                }
              } @else if (readOnly()) {
                Your registration has been submitted.
                @if (referenceNo(); as ref) {
                  Reference number: <span class="font-semibold text-navy tabular-nums">{{ ref }}</span>
                }
              } @else if (activeStepDef()?.kind === 'review') {
                Review all the details before submitting your registration.
              } @else {
                {{ f.description }}
              }
            </p>
          }
        </div>

        @if (loading()) {
          <app-loader activity="detail-page" skeleton="form" [items]="8" text="Loading registration form..." />
        } @else if (loadError(); as message) {
          <app-empty-state title="Registration form could not be loaded" [description]="message" icon="error" />
          <div class="flex justify-center mt-4">
            <button appButton type="button" (click)="load()">
              <app-icon name="refresh" />
              <span>Try again</span>
            </button>
          </div>
        } @else if (form(); as f) {
          <div class="sticky top-0 z-30 bg-white/95 backdrop-blur-xs -mx-4 sm:-mx-5 lg:-mx-6 px-4 sm:px-5 lg:px-6 py-2.5 mb-5 border-b border-slate-200/80">
            <app-stepper
              variant="wizard"
              ariaLabel="Registration steps"
              [steps]="stepperSteps()"
              [currentStep]="activeStep()"
              [completedSteps]="completedSteps()"
              (stepClick)="goToStep($event)"
            />
          </div>

          @if (activeStepDef(); as step) {
            <div class="bg-white rounded-xl border border-[#D6E3F0] shadow-xs p-5 sm:p-7 space-y-6">
              <div class="pb-3.5 border-b border-[#E8EEF5] flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
                <div class="min-w-0">
<<<<<<< HEAD
                  <h2 class="text-lg sm:text-[19px] font-bold text-[#7C0E44] leading-tight">{{ step.title }}</h2>
                  <p class="text-xs text-slate-500 mt-0.5">{{ step.subtitle }}</p>
=======
                  <h2 class="text-lg sm:text-[19px] font-bold text-[#0B2A6B] m-0 leading-tight">{{ step.title }}</h2>
                  <p class="text-xs text-slate-500 m-0 mt-0.5">{{ step.subtitle }}</p>
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
                </div>
                @if (step.kind === 'form' && !readOnly()) {
                  <span class="text-xs text-slate-500 font-medium shrink-0">
                    Required fields marked <span class="text-[#DC2626] font-bold">*</span>
                  </span>
                }
              </div>

              @if (step.kind === 'form') {
                @for (view of sectionViews(); track view.section.key) {
                  <section class="space-y-4">
                    @if (view.groupTitle) {
                      <div class="pb-2 border-b border-[#E8EEF5]">
                        <h3 class="text-[19px] font-semibold text-[#1E3A5F] tracking-tight">{{ view.groupTitle }}</h3>
                      </div>
                      <h4 class="text-[15px] font-semibold text-[#1E3A5F]">{{ view.section.title }}</h4>
                    } @else if (view.section.group) {
                      <h4 class="text-[15px] font-semibold text-[#1E3A5F]">{{ view.section.title }}</h4>
                    } @else {
                      <div class="pb-2 border-b border-[#E8EEF5]">
                        <h3 class="text-[19px] font-semibold text-[#1E3A5F] tracking-tight">{{ view.section.title }}</h3>
                      </div>
                    }
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 sm:gap-y-4.5 pt-1">
                      @for (field of view.fields; track field.key) {
                        <div [class.md:col-span-2]="(field.colSpan ?? 1) > 1">
                          <app-otr-field
                            [field]="field"
                            [values]="activeValues()"
                            [error]="activeErrors()[field.key]"
                            [document]="documents()[field.key]"
                            [disabled]="readOnly() || saving() !== null"
                            [uploading]="uploadingField() === field.key"
                            (valueChange)="onValueChange(step, field.key, $event)"
                            (fileSelected)="uploadDocument(field, $event)"
                            (fileRemoved)="removeDocument(field)"
                            (fileViewed)="viewDocument(field)"
                          />
                        </div>
                      }
                    </div>
                  </section>
                }
              } @else {
                <app-otr-review
                  [form]="f"
                  [values]="values()"
                  [documents]="documents()"
                  [errors]="errors()"
                  [declaration]="step.declaration"
                  [accepted]="declarationAccepted()"
                  [declarationError]="generalErrors()['declarationAccepted']"
                  [readOnly]="readOnly()"
                  [stepKeys]="viewableStepKeys()"
                  [editableStepKeys]="editableReviewStepKeys()"
                  (editStep)="goToStep($event)"
                  (viewDocument)="viewDocumentByKey($event)"
                  (acceptedChange)="onDeclarationChange($event)"
                />
              }

              <div class="pt-4 border-t border-[#E8EEF5] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                <div class="w-full sm:w-auto flex justify-start">
                  @if (!hasPreviousNavigableStep()) {
                    <button appButton variant="outline" size="lg" type="button" (click)="leave()">
                      <app-icon name="chevron-left" />
                      <span>Back to Profile</span>
                    </button>
                  } @else {
                    <button appButton variant="outline" size="lg" type="button" [disabled]="saving() !== null" (click)="previousStep()">
                      <app-icon name="chevron-left" />
                      <span>Previous</span>
                    </button>
                  }
                </div>

                <div class="w-full sm:w-auto flex flex-wrap items-center gap-2.5 sm:gap-3 sm:ml-auto justify-end">
                  @if (step.kind === 'form') {
                    @if (!readOnly()) {
                      <button appButton variant="outline" size="lg" type="button" [disabled]="saving() !== null" (click)="saveDraft()">
                        <span>{{ saving() === 'draft' ? 'Saving...' : 'Save' }}</span>
                      </button>
                    }
                    <button appButton size="lg" type="button" [disabled]="saving() !== null" (click)="nextStep()">
                      <span>{{ saving() === 'next' ? 'Saving...' : 'Next Step' }}</span>
                      <app-icon name="chevron-right" />
                    </button>
                  } @else {
                    @if (isSubmittedState()) {
                      <button appButton variant="outline" size="lg" type="button" (click)="downloadPdf()" title="Download complete details in PDF">
                        <app-icon name="document-download" [stroke]="2" />
                        <span>Download PDF</span>
                      </button>
                      @if (!editMode() && canEditAnyStep()) {
                        <button appButton variant="outline" size="lg" type="button" (click)="enableEditMode()">
                          <app-icon name="edit" size="sm" />
                          <span>Edit Organization Registration Form</span>
                        </button>
                      }
                      <button appButton size="lg" type="button" (click)="leave()">
                        <span>Back to Profile</span>
                      </button>
                    } @else {
                      <!-- Download PDF is commented out before registration is submitted
                      <button appButton variant="outline" size="lg" type="button" (click)="downloadPdf()" title="Download complete details in PDF">
                        <app-icon name="document-download" [stroke]="2" />
                        <span>Download PDF</span>
                      </button>
                      -->
                      @if (canSubmit()) {
                        <button appButton size="lg" type="button" [disabled]="saving() !== null" (click)="submit()">
                          <span>{{ saving() === 'submit' ? 'Submitting...' : 'Register' }}</span>
                        </button>
                      }
                    }
                  }
                </div>
              </div>
            </div>
          }
        }
      </main>

      <!-- A change to a saved step needs its reason (PATCH, kept in the change history) -->
      <app-action-modal
        [isOpen]="reasonOpen()"
        title="Reason for change"
        description="This step is already saved. Tell us why you are changing it; the reason is kept in the change history."
        [showCloseButton]="true"
        [closeOnBackdrop]="false"
        [reverseButtons]="true"
        maxWidthClass="max-w-md"
        primaryLabel="Save changes"
        secondaryLabel="Cancel"
        [disablePrimary]="saving() !== null"
        (primaryAction)="confirmReason()"
        (secondaryAction)="cancelReason()"
        (close)="cancelReason()"
      >
        <div class="mt-3">
          <label class="block mb-1 text-[13px] font-medium text-slate-700" for="otr-change-reason">
            Reason <span class="text-[#DC2626] font-bold">*</span>
          </label>
          <textarea
            appInput
            id="otr-change-reason"
            class="w-full"
            rows="3"
            maxlength="500"
            placeholder="e.g. Office address changed"
            [invalid]="reasonSubmitted() && !changeReason().trim()"
            [value]="changeReason()"
            (input)="changeReason.set($any($event.target).value)"
          ></textarea>
          @if (reasonSubmitted() && !changeReason().trim()) {
            <p class="mt-1 text-xs font-medium text-rose-700">Enter the reason for this change.</p>
          }
        </div>
      </app-action-modal>

      <app-action-modal
        [isOpen]="historyOpen()"
        title="Change History"
        description="Every save of your registration steps, newest first."
        [showCloseButton]="true"
        maxWidthClass="max-w-4xl"
        [scrollable]="true"
        primaryLabel="Close"
        [showPrimaryArrow]="false"
        secondaryLabel=""
        (primaryAction)="historyOpen.set(false)"
        (close)="historyOpen.set(false)"
      >
        @if (historyOpen()) {
          <app-otr-update-history
            [form]="form()"
            [logs]="historyLogs()"
            [loading]="historyLoading()"
            [error]="historyError()"
          />
        }
      </app-action-modal>

      <app-action-modal
        [isOpen]="submittedOpen()"
        title="Registration submitted successfully."
        [showCloseButton]="true"
        maxWidthClass="max-w-md"
        primaryLabel="Download PDF"
        secondaryLabel="OK"
        (primaryAction)="downloadPdf()"
        (secondaryAction)="finish()"
        (close)="finish()"
      >
        @if (referenceNo(); as ref) {
          <p class="text-xs sm:text-sm text-slate-600 mt-2 mb-0 tabular-nums">
            Reference number: <span class="font-bold text-navy">{{ ref }}</span>
          </p>
        }
      </app-action-modal>
    </div>
  `
})
export class RegistrationShellComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(OtrRegistrationService);
  private readonly legacy = inject(OtrFormService);
  private readonly pdf = inject(OtrPdfService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly notifications = inject(NotificationService);
  private readonly storage = inject(MemoryStoreService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly form = this.api.form;
  readonly records = this.api.records;

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly activeStep = signal(1);
  readonly editMode = signal(this.route.snapshot.queryParamMap.get('edit') === 'true');
  /** The user's answers per step key, as edited on screen (saved to the backend step by step). */
  readonly values = signal<Record<string, OtrStepValues>>({});
  /** The backend's validation messages per step and field. */
  readonly errors = signal<OtrErrorMap>({});
  readonly saving = signal<SavingState>(null);
  readonly uploadingField = signal<string | null>(null);
  /** Documents chosen or replaced locally in the UI; uploaded only when the step/registration is submitted. */
  readonly pendingDocuments = signal<Record<string, File>>({});
  readonly declarationAccepted = signal(false);
  readonly submittedOpen = signal(false);

  /** Reason dialog for a change to a saved step (PATCH). */
  readonly reasonOpen = signal(false);
  readonly changeReason = signal('');
  readonly reasonSubmitted = signal(false);
  private pendingChange: { step: OtrStepDef; state: 'next' | 'draft'; done: () => void } | null = null;
  /** Steps whose form record already saved in this session while a pending document upload failed and awaits retry. */
  private readonly pendingDocRetrySteps = new Set<string>();

  /** Change history (GET /otr/me/update-logs). */
  readonly historyOpen = signal(false);
  readonly historyLoading = signal(false);
  readonly historyError = signal<string | null>(null);
  readonly historyLogs = signal<OtrUpdateLogDto[]>([]);
  /** The history button shows when permitted (`OtrMeUpdateLogs` GET) and at least one step is saved. */
  readonly canViewHistory = computed(() =>
    !this.tableAccess.loaded() || this.tableAccess.can('OtrMeUpdateLogs', 'GET')
  );
  readonly hasSavedSteps = computed(() => this.completedSteps().length > 0);

  readonly isSubmittedState = computed(() => isSubmitted(this.records()));
  readonly canSubmit = computed(() => !this.tableAccess.loaded() || this.tableAccess.can('OtrMeSubmit', 'POST'));
  readonly viewableStepKeys = computed(() => OTR_STEP_KEYS.filter(key => this.canViewStepKey(key)));
  readonly canEditAnyStep = computed(() =>
    OTR_STEP_KEYS.some(key => this.canEditStepKey(key))
  );
  readonly editableReviewStepKeys = computed(() => {
    if (this.isSubmittedState() && !this.editMode()) return [];
    return OTR_STEP_KEYS.filter(key => this.canEditStepKey(key));
  });
  readonly readOnly = computed(() => {
    if (this.isSubmittedState() && !this.editMode()) return true;
    const step = this.activeStepDef();
    if (step?.kind === 'form') return !this.canEditStepKey(step.key);
    return this.isSubmittedState() && !this.editMode();
  });
  readonly referenceNo = computed(() => referenceNumber(this.records()));
  readonly documents = computed(() => {
    const form = this.form();
    const base = form ? documentsFrom(form, this.records()) : {};
    const pending = this.pendingDocuments();
    if (Object.keys(pending).length === 0) return base;
    const merged: Record<string, OtrDocument> = { ...base };
    for (const [key, file] of Object.entries(pending)) {
      merged[key] = { fieldKey: key, fileName: file.name, sizeBytes: file.size, url: null };
    }
    return merged;
  });
  readonly stepperSteps = computed<StepperStep[]>(() =>
    (this.form()?.steps ?? []).map(s => ({
      label: s.title,
      disabled: !this.isStepNavigable(s)
    }))
  );
  readonly hasPreviousNavigableStep = computed(() => this.previousNavigableStepNumber() !== null);
  readonly completedSteps = computed(() => {
    const form = this.form();
    if (!form) return [];
    const saved = savedStepNumbers(form, this.records());
    return this.readOnly() ? [...saved, form.steps[form.steps.length - 1].number] : saved;
  });
  readonly activeStepDef = computed(() => this.form()?.steps.find(s => s.number === this.activeStep()));
  readonly activeValues = computed(() => {
    const step = this.activeStepDef();
    return step ? this.values()[step.key] ?? {} : {};
  });
  readonly activeErrors = computed(() => {
    const step = this.activeStepDef();
    return step ? this.errors()[step.key] ?? {} : {};
  });
  readonly generalErrors = computed(() => this.errors()[OTR_GENERAL_ERRORS] ?? {});

  /** The sections of the active step with their visible fields. */
  readonly sectionViews = computed<SectionView[]>(() => {
    const step = this.activeStepDef();
    if (!step || step.kind !== 'form') return [];
    const values = this.activeValues();
    let lastGroup: string | undefined;
    return step.sections.flatMap(section => {
      const fields = section.fields.filter(f => isFieldVisible(f, values));
      const groupTitle = section.group && section.group !== lastGroup ? section.group : undefined;
      lastGroup = section.group;
      return fields.length ? [{ section, groupTitle, fields }] : [];
    });
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api
      .load(this.viewableStepKeys())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ form, records }) => {
          const base = this.valuesFrom(form, records);
          const draft = this.readLocalDraft();
          const submitted = isSubmitted(records);
          if (draft && !draft.editMode && submitted && !this.editMode()) {
            this.clearLocalDraft();
          }
          const applyDraft =
            !!draft &&
            ((!submitted && !draft.editMode) || (submitted && this.editMode() && draft.editMode));
          this.values.set(applyDraft ? this.mergeLocalDraft(form, base, draft.steps, draft.savedAt, records) : base);
          this.declarationAccepted.set(
            applyDraft && !submitted && typeof draft.declarationAccepted === 'boolean'
              ? draft.declarationAccepted
              : submitted
          );
          this.pendingDocuments.set({});
          this.pendingDocRetrySteps.clear();
          this.errors.set({});
          this.activeStep.set(this.startStep(form, records));
          this.loading.set(false);
          this.refreshActiveStep();
        },
        error: (error: unknown) => {
          this.loadError.set(this.loadErrorMessage(error));
          this.loading.set(false);
        }
      });
  }

  onValueChange(step: OtrStepDef, key: string, value: OtrValue): void {
    this.values.update(all => ({ ...all, [step.key]: setStepValue(step, all[step.key] ?? {}, key, value) }));
    // If identityDocumentType changes, clear or update error message on identityDocumentNumber to reflect new document name
    if (key === 'identityDocumentType') {
      const numField = stepFields(step).find(f => f.key === 'identityDocumentNumber');
      if (numField) {
        const msg = fieldError(numField, this.values()[step.key] ?? {});
        if (msg) this.setFieldError(step.key, 'identityDocumentNumber', msg);
        else this.clearError(step.key, 'identityDocumentNumber');
      }
    }
    // Check the field as the user types, so the message shows without waiting for "Save & Next".
    const field = stepFields(step).find(f => f.key === key);
    const message = field && field.type !== 'file' ? fieldError(field, this.values()[step.key] ?? {}) : undefined;
    if (message) this.setFieldError(step.key, key, message);
    else this.clearError(step.key, key);
  }

  onDeclarationChange(accepted: boolean): void {
    this.declarationAccepted.set(accepted);
    this.clearError(OTR_GENERAL_ERRORS, 'declarationAccepted');
  }

  /** Stepper click: back at any time; forward saves the current step and stops at the first unsaved step. */
  goToStep(target: number): void {
    const current = this.activeStep();
    const targetStep = this.form()?.steps.find(s => s.number === target);
    if (!targetStep || !this.isStepNavigable(targetStep) || target === current || this.saving() !== null) return;
    if (target < current || this.readOnly()) {
      this.show(target);
      return;
    }
    this.saveAndAdvance(target);
  }

  nextStep(): void {
    const next = this.nextNavigableStepNumber();
    if (next !== null) this.goToStep(next);
  }

  previousStep(): void {
    const prev = this.previousNavigableStepNumber();
    if (prev !== null) this.show(prev);
  }

  /** Saves the current details to localStorage only (submitted to the backend on Next/Submit). */
  saveDraft(): void {
    const step = this.activeStepDef();
    if (!step || step.kind !== 'form' || this.readOnly() || this.saving() !== null) return;
    this.saveLocalDraft();
    this.notifications.success(
      `${step.title} data is saved in your browser on this system. Click "Next Step" to save it properly to the portal.`,
      'Saved in Browser',
      7000
    );
  }

  submit(): void {
    if (this.saving() !== null) return;
    this.saving.set('submit');
    const form = this.form();
    const allFields = form ? formSteps(form).flatMap(stepFields) : [];
    this.uploadPendingDocuments$(allFields)
      .pipe(
        switchMap(() => this.api.submit(this.declarationAccepted())),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: () => {
          this.saving.set(null);
          this.clearLocalDraft();
          this.pendingDocuments.set({});
          this.pendingDocRetrySteps.clear();
          this.errors.set({});
          this.submittedOpen.set(true);
        },
        error: (error: unknown) => {
          this.saving.set(null);
          if (error instanceof PendingUploadError) {
            const targetStep = form ? stepOfField(form, error.fieldKey)?.key : undefined;
            if (targetStep) {
              this.setFieldError(targetStep, error.fieldKey, this.fieldMessage(error.causeError, error.fieldKey));
            }
            this.notifyFailure(error.causeError);
            return;
          }
          if (form && error instanceof ApiError && error.fieldErrors.length > 0) {
            const errors = mapFieldErrors(error.fieldErrors, form);
            this.errors.set(errors);
            const step = firstStepWithErrors(form, errors);
            this.notifications.error(
              step
                ? `Some details need correcting before you can register. Start with "${step.title}".`
                : Object.values(errors[OTR_GENERAL_ERRORS] ?? {})[0] ?? error.message
            );
            return;
          }
          this.notifyFailure(error);
        }
      });
  }

  uploadDocument(field: OtrFieldDef, file: File): void {
    const step = this.activeStepDef();
    if (!step || !field.documentType) return;
    this.pendingDocuments.update(all => ({ ...all, [field.key]: file }));
    this.clearError(step.key, field.key);
  }

  removeDocument(field: OtrFieldDef): void {
    const step = this.activeStepDef();
    if (!step || !field.documentType) return;
    if (this.pendingDocuments()[field.key]) {
      this.pendingDocuments.update(all => {
        const next = { ...all };
        delete next[field.key];
        return next;
      });
      this.clearError(step.key, field.key);
      return;
    }
    this.uploadingField.set(field.key);
    this.api
      .deleteDocument(field.key, field.documentType)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.uploadingField.set(null);
          this.clearError(step.key, field.key);
        },
        error: (error: unknown) => {
          this.uploadingField.set(null);
          this.setFieldError(step.key, field.key, this.fieldMessage(error, field.key));
        }
      });
  }

  viewDocument(field: OtrFieldDef): void {
    const staged = this.pendingDocuments()[field.key];
    if (staged) {
      if (typeof window !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const objectUrl = URL.createObjectURL(staged);
        window.open(objectUrl, '_blank', 'noopener');
      }
      return;
    }
    if (!field.documentType) return;
    const doc = this.documents()[field.key];
    this.api
      .openDocumentInNewTab(field.documentType, doc?.fileName)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: (error: unknown) => this.notifyFailure(error)
      });
  }

  /** "View" on the review step, which only knows the field key. */
  viewDocumentByKey(fieldKey: string): void {
    const form = this.form();
    const field = form ? formSteps(form).flatMap(stepFields).find(f => f.key === fieldKey) : undefined;
    if (field) this.viewDocument(field);
  }

  downloadPdf(): void {
    this.pdf.generateOtrPdf(this.legacy.formData(), this.referenceNo());
  }

  goBack(): void {
    if (this.hasPreviousNavigableStep() && !this.loading() && !this.loadError()) {
      this.previousStep();
    } else {
      this.leave();
    }
  }

  leave(): void {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    void (returnUrl ? this.router.navigateByUrl(returnUrl) : this.router.navigate(['/profile']));
  }

  finish(): void {
    this.submittedOpen.set(false);
    void this.router.navigate(['/profile']);
  }

  // ------------------------------------------------------------------ internals

  private saveAndAdvance(target: number): void {
    const step = this.activeStepDef();
    if (!step || step.kind !== 'form' || this.readOnly()) {
      this.show(target);
      return;
    }
    this.saveStep(step, 'next', () => {
      if (this.isSubmittedState() && this.editMode()) {
        this.show(target);
        return;
      }
      // Never move past a navigable step the backend holds no saved record for.
      const form = this.form();
      const firstUnsavedNavigable = form
        ? formSteps(form).find(s => this.isStepNavigable(s) && !hasSavedStep(s.key, this.records()[s.key]))?.number
        : undefined;
      this.show(firstUnsavedNavigable !== undefined ? Math.min(target, firstUnsavedNavigable) : target);
    });
  }

  private saveStep(step: OtrStepDef, state: 'next' | 'draft', done: () => void): void {
    if (this.saving() !== null) return;
    const stepValues = this.values()[step.key] ?? {};
    // When clicking Next, enforce mandatory document uploads and FormManager validation
    const dynamicErrors = state === 'next' ? dynamicFieldErrors(step, stepValues) : {};
    const docErrors = state === 'next' ? stepDocumentErrors(step, stepValues, this.documents()) : {};
    const stepErrors = { ...dynamicErrors, ...docErrors };

    if (Object.keys(stepErrors).length > 0) {
      this.errors.update(all => ({ ...all, [step.key]: { ...(all[step.key] ?? {}), ...stepErrors } }));
      if (Object.keys(docErrors).length > 0) {
        this.notifications.error(`Please upload all mandatory documents in ${step.title}.`);
      } else {
        this.notifications.error(`Please correct the highlighted fields in ${step.title}.`);
      }
      this.scrollToTop();
      return;
    }
    const record = this.records()[step.key];
    if (hasSavedStep(step.key, record)) {
      const formChanged = stepPayloadChanged(step, stepValues, record, this.api.lookups());
      const hasPendingDocs = this.hasPendingStepDocuments(step);
      // A saved step: nothing to send when nothing changed; if only documents remain (e.g. after a failed upload),
      // upload them directly without re-saving the step or prompting for a change reason.
      if (!formChanged && !hasPendingDocs) {
        if (state === 'draft') this.notifications.info('No changes to save.');
        else done();
        return;
      }
      if (!formChanged && hasPendingDocs && (!this.isSubmittedState() || this.pendingDocRetrySteps.has(step.key))) {
        this.persistPendingDocuments(step, state, done);
        return;
      }
      this.pendingChange = { step, state, done };
      this.changeReason.set('');
      this.reasonSubmitted.set(false);
      this.reasonOpen.set(true);
      return;
    }
    this.persist(step, state, undefined, done);
  }

  /** "Save changes" in the reason dialog. */
  confirmReason(): void {
    const pending = this.pendingChange;
    this.reasonSubmitted.set(true);
    const reason = this.changeReason().trim();
    if (!pending || !reason) return;
    this.reasonOpen.set(false);
    this.pendingChange = null;
    this.persist(pending.step, pending.state, reason, pending.done);
  }

  cancelReason(): void {
    this.reasonOpen.set(false);
    this.pendingChange = null;
  }

  openHistory(): void {
    if (!this.canViewHistory()) return;
    this.historyOpen.set(true);
    this.historyLoading.set(true);
    this.historyError.set(null);
    this.api
      .updateLogs()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: logs => {
          this.historyLogs.set(logs);
          this.historyLoading.set(false);
        },
        error: (error: unknown) => {
          this.historyError.set(error instanceof ApiError ? error.message : 'Please try again.');
          this.historyLoading.set(false);
        }
      });
  }

  private hasPendingStepDocuments(step: OtrStepDef): boolean {
    const pending = this.pendingDocuments();
    return stepFields(step).some(f => f.type === 'file' && !!pending[f.key]);
  }

  private uploadPendingDocuments$(fields: OtrFieldDef[]): Observable<void> {
    const pending = this.pendingDocuments();
    const queue = fields.filter(f => f.type === 'file' && !!f.documentType && !!pending[f.key]);
    if (queue.length === 0) return of(undefined);
    return from(queue).pipe(
      concatMap(field => {
        this.uploadingField.set(field.key);
        return this.api.uploadDocument(field.key, field.documentType!, pending[field.key]).pipe(
          tap(() => {
            this.pendingDocuments.update(all => {
              const next = { ...all };
              delete next[field.key];
              return next;
            });
          }),
          catchError(error => throwError(() => new PendingUploadError(field.key, error))),
          finalize(() => {
            if (this.uploadingField() === field.key) this.uploadingField.set(null);
          })
        );
      }),
      toArray(),
      map(() => undefined)
    );
  }

  /** Uploads only pending documents on an already-saved step (no form fields changed). */
  private persistPendingDocuments(step: OtrStepDef, state: 'next' | 'draft', done: () => void): void {
    this.saving.set(state);
    this.uploadPendingDocuments$(stepFields(step))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(null);
          this.pendingDocRetrySteps.delete(step.key);
          this.clearStepErrors(step.key);
          done();
        },
        error: (error: unknown) => {
          this.saving.set(null);
          this.handlePersistError(step, error, false);
        }
      });
  }

  /** PUT for a new step, PATCH with the reason for a change to a saved one. */
  private persist(step: OtrStepDef, state: 'next' | 'draft', reason: string | undefined, done: () => void): void {
    this.saving.set(state);
    const payload = toStepPayload(step, this.values()[step.key] ?? {}, this.api.lookups());
    let formSavedInCall = false;
    this.api
      .saveStep(step.key, payload, reason)
      .pipe(
        tap(record => {
          formSavedInCall = true;
          this.applySavedStepRecord(step, record);
        }),
        switchMap(record => this.uploadPendingDocuments$(stepFields(step)).pipe(map(() => record))),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: () => {
          this.saving.set(null);
          this.pendingDocRetrySteps.delete(step.key);
          this.clearStepErrors(step.key);
          done();
        },
        error: (error: unknown) => {
          this.saving.set(null);
          this.handlePersistError(step, error, formSavedInCall);
        }
      });
  }

  private applySavedStepRecord(step: OtrStepDef, record: OtrStepRecord): void {
    // Show what the backend stored (trimmed, upper-cased PAN / IFSC, copied office address) so retry checks stay in sync.
    const latestRecord = this.records()[step.key] ?? record;
    this.values.update(all => ({ ...all, [step.key]: initialStepValues(step, latestRecord) }));
    this.clearLocalDraftStep(step.key);
    this.clearStepErrors(step.key);
  }

  private clearStepErrors(stepKey: string): void {
    if (!this.errors()[stepKey]) return;
    this.errors.update(all => {
      const next = { ...all };
      delete next[stepKey];
      return next;
    });
  }

  private handlePersistError(step: OtrStepDef, error: unknown, formJustSaved: boolean): void {
    if (error instanceof PendingUploadError) {
      if (formJustSaved) {
        this.pendingDocRetrySteps.add(step.key);
      }
      const docMessage = this.fieldMessage(error.causeError, error.fieldKey);
      this.setFieldError(step.key, error.fieldKey, docMessage);
      this.notifications.error(
        formJustSaved
          ? `${step.title} details were saved, but the document upload failed: ${docMessage}`
          : docMessage
      );
      this.scrollToTop();
      return;
    }
    const form = this.form();
    if (form && error instanceof ApiError && error.fieldErrors.length > 0) {
      const mapped = mapFieldErrors(error.fieldErrors, form, step.key);
      this.errors.update(all => ({ ...all, [step.key]: mapped[step.key] ?? {} }));
      const general = Object.values(mapped[OTR_GENERAL_ERRORS] ?? {});
      const count = Object.keys(mapped[step.key] ?? {}).length;
      this.notifications.error(
        count > 0 ? `Please correct the highlighted fields in ${step.title}.` : general[0] ?? error.message
      );
      this.scrollToTop();
      return;
    }
    this.notifyFailure(error);
  }

  private show(stepNumber: number): void {
    this.activeStep.set(stepNumber);
    this.scrollToTop();
    this.refreshActiveStep();
  }

  /**
   * Re-reads the open step's definition (GET /otr/form/steps/{stepKey}): when the admin changed its FormManager
   * schema since the form was loaded, the step is redrawn with the new fields; typed values are kept.
   */
  private refreshActiveStep(): void {
    const step = this.activeStepDef();
    if (!step || step.kind !== 'form' || this.readOnly()) return;
    this.api
      .refreshStep(step.key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(next => {
        if (!next) return;
        this.values.update(all => ({ ...all, [next.key]: mergeStepValues(next, all[next.key] ?? {}, this.records()[next.key]) }));
      });
  }

  private scrollToTop(): void {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        /* not available (tests) */
      }
    }
  }

  private valuesFrom(form: OtrFormDef, records: OtrRecords): Record<string, OtrStepValues> {
    const values: Record<string, OtrStepValues> = {};
    for (const step of formSteps(form)) values[step.key] = initialStepValues(step, records[step.key]);
    return values;
  }

  private localDraftKey(): string {
    const owner = this.auth.currentUser()?.id ?? 'guest';
    return `${OTR_DRAFT_KEY_PREFIX}_${owner}`;
  }

  private saveLocalDraft(): void {
    const payload: OtrLocalDraft = {
      editMode: this.editMode(),
      steps: this.values(),
      declarationAccepted: this.declarationAccepted(),
      savedAt: new Date().toISOString()
    };
    this.storage.setItem(this.localDraftKey(), payload);
  }

  private readLocalDraft(): OtrLocalDraft | null {
    const draft = this.storage.getItem<OtrLocalDraft>(this.localDraftKey());
    if (!draft || typeof draft !== 'object' || !draft.steps || typeof draft.steps !== 'object') {
      return null;
    }
    return draft;
  }

  private mergeLocalDraft(
    form: OtrFormDef,
    base: Record<string, OtrStepValues>,
    draftSteps: Record<string, OtrStepValues>,
    draftSavedAt?: string,
    records: OtrRecords = {}
  ): Record<string, OtrStepValues> {
    const merged: Record<string, OtrStepValues> = { ...base };
    const draftTime = draftSavedAt ? Date.parse(draftSavedAt) : Number.NaN;
    for (const step of formSteps(form)) {
      const saved = draftSteps[step.key];
      if (!saved || typeof saved !== 'object') continue;
      const rec = records[step.key];
      const serverTime = this.recordTimestamp(rec);
      if (Number.isFinite(draftTime) && serverTime !== null && serverTime >= draftTime) {
        continue;
      }
      let nextStepValues = { ...(merged[step.key] ?? {}) };
      for (const field of stepFields(step)) {
        if (field.type === 'file') continue;
        if (Object.prototype.hasOwnProperty.call(saved, field.key)) {
          nextStepValues = setStepValue(step, nextStepValues, field.key, saved[field.key]);
        }
      }
      merged[step.key] = nextStepValues;
    }
    return merged;
  }

  private recordTimestamp(record: OtrStepRecord | null | undefined): number | null {
    if (!record) return null;
    for (const key of ['updatedAt', 'submittedAt', 'createdAt']) {
      const raw = record[key];
      if (typeof raw === 'string' && raw.trim()) {
        const parsed = Date.parse(raw);
        if (Number.isFinite(parsed)) return parsed;
      }
    }
    return null;
  }

  private clearLocalDraft(): void {
    this.storage.removeItem(this.localDraftKey());
  }

  private clearLocalDraftStep(stepKey: string): void {
    const draft = this.readLocalDraft();
    if (!draft) return;
    if (!(stepKey in draft.steps)) return;
    const nextSteps = { ...draft.steps };
    delete nextSteps[stepKey];
    if (Object.keys(nextSteps).length === 0) {
      this.clearLocalDraft();
      return;
    }
    this.storage.setItem(this.localDraftKey(), { ...draft, steps: nextSteps });
  }

  /** Unlocks edit mode on a submitted registration (when Edit permission is granted) and opens the step prefilled. */
  enableEditMode(stepNumber?: number): void {
    if (!this.canEditAnyStep()) return;
    this.editMode.set(true);
    const requested = stepNumber !== undefined ? this.form()?.steps.find(s => s.number === stepNumber) : undefined;
    const target = requested && this.isStepNavigable(requested) ? requested.number : this.firstEditableStepNumber();
    this.show(target);
  }

  private canViewStepKey(stepKey: string): boolean {
    if (!this.tableAccess.loaded()) return true;
    const table = STEP_PERMISSION_TABLE[stepKey];
    return !!table && this.tableAccess.can(table, 'GET');
  }

  /** True when the current user's role permits creating or editing this step (`PUT` for saved steps). */
  private canEditStepKey(stepKey: string): boolean {
    if (!this.tableAccess.loaded()) return true;
    const table = STEP_PERMISSION_TABLE[stepKey];
    if (!table) return false;
    if (hasSavedStep(stepKey, this.records()[stepKey])) {
      return this.tableAccess.can(table, 'PUT');
    }
    return this.tableAccess.can(table, 'POST') || this.tableAccess.can(table, 'PUT');
  }

  private isStepNavigable(step: OtrStepDef): boolean {
    if (step.kind === 'review') return true;
    if (!this.tableAccess.loaded()) return true;
    if (this.isSubmittedState() && this.editMode()) {
      return this.canEditStepKey(step.key);
    }
    return this.canViewStepKey(step.key) || this.canEditStepKey(step.key);
  }

  private firstEditableStepNumber(form: OtrFormDef | null = this.form()): number {
    if (!form) return 1;
    return formSteps(form).find(s => this.canEditStepKey(s.key))?.number ?? 1;
  }

  private nextNavigableStepNumber(fromStep = this.activeStep()): number | null {
    return this.form()?.steps.find(s => s.number > fromStep && this.isStepNavigable(s))?.number ?? null;
  }

  private previousNavigableStepNumber(fromStep = this.activeStep()): number | null {
    const steps = this.form()?.steps ?? [];
    return [...steps].reverse().find(s => s.number < fromStep && this.isStepNavigable(s))?.number ?? null;
  }

  /** Submitted: the review unless opened in edit mode. Otherwise ?step= when reachable, else the first unsaved step. */
  private startStep(form: OtrFormDef, records: OtrRecords): number {
    const last = form.steps[form.steps.length - 1]?.number ?? 1;
    const asked = Number.parseInt(this.route.snapshot.queryParamMap.get('step') ?? '', 10);
    if (isSubmitted(records)) {
      if (this.editMode() && this.canEditAnyStep()) {
        const askedStep = Number.isInteger(asked) ? form.steps.find(s => s.number === asked) : undefined;
        if (askedStep && (askedStep.kind === 'review' || this.canEditStepKey(askedStep.key))) {
          return askedStep.number;
        }
        return this.firstEditableStepNumber(form);
      }
      return last;
    }
    const openNavigable = formSteps(form).find(s => this.isStepNavigable(s) && !hasSavedStep(s.key, records[s.key]));
    const current = this.tableAccess.loaded()
      ? (openNavigable?.number ?? last)
      : currentStepNumber(form, records);
    const askedStep = Number.isInteger(asked) ? form.steps.find(s => s.number === asked) : undefined;
    return askedStep && askedStep.number <= current && this.isStepNavigable(askedStep) ? askedStep.number : current;
  }

  private clearError(stepKey: string, fieldKey: string): void {
    if (!this.errors()[stepKey]?.[fieldKey]) return;
    this.errors.update(all => {
      const step = { ...(all[stepKey] ?? {}) };
      delete step[fieldKey];
      return { ...all, [stepKey]: step };
    });
  }

  private setFieldError(stepKey: string, fieldKey: string, message: string): void {
    this.errors.update(all => ({ ...all, [stepKey]: { ...(all[stepKey] ?? {}), [fieldKey]: message } }));
  }

  /** The backend's message for one field (document errors are plain messages). */
  private fieldMessage(error: unknown, fieldKey: string): string {
    if (error instanceof ApiError) {
      return error.fieldErrors.find(e => e.field.toLowerCase() === fieldKey.toLowerCase())?.message ?? error.message;
    }
    return 'The document could not be saved. Please try again.';
  }

  private notifyFailure(error: unknown): void {
    const message = error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
    this.notifications.error(message);
  }

  private loadErrorMessage(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.isForbidden) return 'Your role does not have access to Organization Registration.';
      return error.message;
    }
    return 'Please try again.';
  }
}
