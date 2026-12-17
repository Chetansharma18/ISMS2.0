import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
import { ProgressRingComponent } from '../../../shared/components/progress-ring/progress-ring.component';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { OtrFormDef, OtrRecords, OtrRegistrationStatusDto, OtrStepValues } from '../../registration/models/otr-api.model';
import { documentsFrom, formSteps, hasSavedStep, initialStepValues, isSubmitted, referenceNumber } from '../../registration/otr-form.util';
import { OtrReviewComponent } from '../../registration/parts/otr-review.component';
import {
  DEFAULT_OTR_PROFILE_PERMISSIONS,
  OtrProfilePermissions,
  hasFilledOtrFromRegStatus,
  profileCompletion,
  profileSteps,
  profileStepsFromRegStatus
} from '../profile-view.util';

/**
 * Compact OTR Profile Completion card for `/profile` driven by `/api/otr/me/reg-status`.
 * Clicking View / Edit opens the full OTR details view inline inside `/profile` with
 * permission-gated Update/Edit actions per section (`OtrMeOrganisation`, `OtrMeAuthorizedPerson`, `OtrMeBankDetails`).
 */
@Component({
  selector: 'app-profile-otr-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, IconComponent, LoaderComponent, ProgressRingComponent, StatusBadgeComponent, OtrReviewComponent],
  host: { class: 'flex flex-col gap-5' },
  template: `
    @let f = form();
<<<<<<< HEAD
    @let status = regStatus();

    <!-- Single OTR Profile Completion Card -->
    <div class="w-full bg-white border border-[#EADCE2] rounded-[10px] p-4 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
      <div class="flex flex-col sm:flex-row items-center sm:items-start md:items-center text-center sm:text-left gap-4 sm:gap-6 flex-1 min-w-0">
        <app-progress-ring [value]="completion()" [complete]="submitted()" class="w-20 h-20 sm:w-24 sm:h-24" />
        <div class="flex-1 min-w-0 space-y-1.5">
          <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
            <h2 class="text-base sm:text-[17px] font-bold text-[#25212A]">Organization Registration Form</h2>
=======
    <!-- Progress and the main action -->
    <div class="w-full bg-white border border-[#E4E7F1] rounded-[10px] p-4 sm:p-6 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
      <div class="flex flex-col sm:flex-row items-center sm:items-start md:items-center text-center sm:text-left gap-4 sm:gap-6 flex-1 min-w-0">
        <app-progress-ring [value]="completion()" [complete]="submitted()" class="w-20 h-20 sm:w-24 sm:h-24" />
        <div class="flex-1 min-w-0 space-y-1.5">
          <h2 class="text-base sm:text-[17px] font-bold text-[#1A2240] m-0">{{ f?.title || 'Organization Registration' }}</h2>
          <p class="text-xs sm:text-[13px] text-[#525B76] leading-relaxed m-0 max-w-3xl">
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
            @if (submitted()) {
              <app-status-badge variant="success">Submitted</app-status-badge>
            } @else if (isSubmissionDue()) {
              <app-status-badge variant="warning">Submission Due</app-status-badge>
            } @else if (isDraft()) {
              <app-status-badge variant="warning">In Draft</app-status-badge>
            } @else {
              <app-status-badge variant="neutral">Not Started</app-status-badge>
            }
          </div>
          <p class="text-xs sm:text-[13px] text-[#625663] leading-relaxed max-w-3xl">
            @if (submitted()) {
              Your Organization Registration Form has been submitted.
              @if (reference(); as ref) {
                Reference number: <span class="font-semibold text-navy tabular-nums">{{ ref }}</span>
              }
            } @else if (isSubmissionDue()) {
              All three registration sections and required documents are ready. Final submission is pending.
            } @else if (isDraft()) {
              Your registration is saved in draft. Complete the remaining sections and upload required documents to submit.
            } @else {
              {{ f?.description || 'Complete all registration steps to become eligible for submitting EOI.' }}
            }
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-center sm:justify-end gap-2.5 shrink-0 w-full lg:w-auto">
        @if (canViewAny() && hasStarted()) {
          <button appButton variant="outline" size="md" type="button" (click)="toggleDetails.emit()">
            <app-icon [name]="detailsOpen() ? 'chevron-up' : 'eye'" size="sm" />
            <span>{{ detailsOpen() ? 'Hide Details' : 'View Details' }}</span>
          </button>
        }

        @if (!hasStarted() && canAddAny()) {
          <button appButton variant="outline" size="md" type="button" (click)="openStart()">
            <app-icon name="edit" size="sm" />
            <span>Start Registration</span>
          </button>
        }

        @if (hasStarted() && canEditAny()) {
          <button appButton variant="outline" size="md" type="button" (click)="openEdit()">
            <app-icon name="edit" size="sm" />
            <span>Edit Organization Registration Form</span>
          </button>
        }

        @if (isSubmissionDue() && permissions().canSubmit) {
          <button appButton size="md" type="button" (click)="openStep.emit(4)">
            <span>Submit Registration</span>
            <app-icon name="forward" size="sm" />
          </button>
        }

        @if (submitted() && f && savedStepKeys().length > 0) {
          <button appButton size="md" type="button" (click)="downloadPdf.emit()">
            <app-icon name="document-download" size="sm" />
            <span>Download PDF</span>
          </button>
        }
      </div>
    </div>

<<<<<<< HEAD
    <!-- Full Details View opened directly inside the /profile page -->
    @if (detailsOpen()) {
      <div class="bg-white border border-[#EADCE2] rounded-[10px] p-4 sm:p-6 shadow-2xs space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EADCE2]">
          <div>
            <h3 class="text-base sm:text-lg font-bold text-[#25212A]">Organization Registration Form Full Details</h3>
            <p class="text-xs text-[#625663] mt-0.5">
              @if (canEditAny()) {
                Review your saved sections below and update any permitted section.
              } @else if (submitted()) {
                Submitted registration details (read-only).
              } @else {
                Review your saved registration details below.
              }
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            @if (permissions().canEditOrganisation) {
              <button appButton variant="outline" size="sm" type="button" (click)="editStep.emit(1)">
                <app-icon name="edit" size="sm" />
                <span>Update Organisation</span>
              </button>
            }
            @if (permissions().canEditAuthPerson) {
              <button appButton variant="outline" size="sm" type="button" (click)="editStep.emit(2)">
                <app-icon name="edit" size="sm" />
                <span>Update Authorized Person</span>
              </button>
            }
            @if (permissions().canEditBank) {
              <button appButton variant="outline" size="sm" type="button" (click)="editStep.emit(3)">
                <app-icon name="edit" size="sm" />
                <span>Update Bank Details</span>
              </button>
            }
          </div>
=======
    @if (f) {
      <!-- Steps of the backend form -->
      <div class="space-y-3 pt-1">
        <h3 class="text-base sm:text-lg font-bold text-slate-900 m-0">Registration Steps</h3>
        <div class="space-y-3">
          @for (step of steps(); track step.number) {
            <div class="bg-white rounded-[10px] border border-[#E4E7F1] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
              <div class="flex items-center gap-3.5 min-w-0">
                <span
                  class="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
                  [class.bg-navy]="step.completed || step.current"
                  [class.text-white]="step.completed || step.current"
                  [class.bg-slate-100]="!step.completed && !step.current"
                  [class.text-slate-400]="!step.completed && !step.current"
                >{{ step.number }}</span>
                <div class="min-w-0">
                  <h4 class="text-[15px] font-bold text-slate-800 m-0 leading-snug">{{ step.title }}</h4>
                  <p class="text-xs text-slate-500 m-0 mt-0.5">{{ step.subtitle }}</p>
                </div>
              </div>
              <div class="flex items-center justify-between md:justify-end gap-3 shrink-0">
                @if (step.completed) {
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#ECFDF5] text-green-700 border border-[#A7F3D0]">
                    <app-icon name="check" size="sm" [stroke]="2.5" />
                    <span>Completed</span>
                  </span>
                  <button appButton variant="outline" size="sm" type="button" (click)="openStep.emit(step.number)">View Details</button>
                } @else {
                  <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                    <app-icon name="clock-circle" size="sm" [stroke]="2" />
                    <span>Pending</span>
                  </span>
                  @if (step.current) {
                    <button appButton size="sm" type="button" (click)="openStep.emit(step.number)">
                      <span>Continue Step</span>
                      <app-icon name="forward" size="sm" />
                    </button>
                  }
                }
              </div>
            </div>
          }
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
        </div>

        @if (detailsLoading()) {
          <app-loader activity="detail-page" scope="section" text="Loading registration details..." />
        } @else if (f && permittedViewStepKeys().length > 0) {
          <app-otr-review
            [form]="f"
            [values]="values()"
            [documents]="documents()"
            [readOnly]="!canEditAny()"
            [stepKeys]="permittedViewStepKeys()"
            [editableStepKeys]="permittedEditStepKeys()"
            (editStep)="editStep.emit($event)"
            (viewDocument)="viewDocument.emit($event)"
          />
        } @else if (status) {
          <p class="text-xs text-[#625663]">No saved details are available for your permitted Organization Registration Form sections yet.</p>
        }
      </div>
    }
  `
})
export class ProfileOtrCardComponent {
  readonly form = input<OtrFormDef | null>(null);
  readonly records = input<OtrRecords>({});
  readonly regStatus = input<OtrRegistrationStatusDto | null>(null);
  readonly detailsOpen = input(false);
  readonly detailsLoading = input(false);
  readonly permissions = input<OtrProfilePermissions>(DEFAULT_OTR_PROFILE_PERMISSIONS);

  /** Opens the registration wizard at this step number (1=Org, 2=AuthPerson, 3=Bank, 4=Preview/Submit). */
  readonly openStep = output<number>();
  /** Opens the registration wizard in edit mode prefilled with previously saved details at this step. */
  readonly editStep = output<number>();
  /** Toggles the full details view inline inside /profile. */
  readonly toggleDetails = output<void>();
  /** "View" on a document: its field key. */
  readonly viewDocument = output<string>();
  /** Downloads the submitted OTR PDF. */
  readonly downloadPdf = output<void>();

  readonly submitted = computed(() => Boolean(this.regStatus()?.isRegistered) || isSubmitted(this.records()));
  readonly isDraft = computed(() => !this.submitted() && (Boolean(this.regStatus()?.isDraft) || hasFilledOtrFromRegStatus(this.regStatus())));
  readonly isSubmissionDue = computed(() => !this.submitted() && Boolean(this.regStatus()?.isSubmissionDue));
  readonly hasStarted = computed(() => this.submitted() || this.isDraft() || this.savedStepKeys().length > 0);

  readonly reference = computed(() => this.regStatus()?.referenceNo ?? referenceNumber(this.records()));
  readonly steps = computed(() => {
    const f = this.form();
    if (f) return profileSteps(f, this.records());
    const status = this.regStatus();
    return status ? profileStepsFromRegStatus(status) : [];
  });
  readonly completion = computed(() => {
    const apiPct = this.regStatus()?.completionPercentage;
    if (typeof apiPct === 'number') return apiPct;
    return this.submitted() ? 100 : profileCompletion(this.steps());
  });
  readonly nextStep = computed(() => this.steps().find(s => s.current)?.number ?? this.steps().at(-1)?.number ?? 1);

  readonly canViewAny = computed(() => {
    const p = this.permissions();
    return p.canViewOrganisation || p.canViewAuthPerson || p.canViewBank;
  });

  readonly canAddAny = computed(() => {
    const p = this.permissions();
    return p.canAddOrganisation || p.canAddAuthPerson || p.canAddBank;
  });

  readonly canEditAny = computed(() => {
    const p = this.permissions();
    return p.canEditOrganisation || p.canEditAuthPerson || p.canEditBank;
  });

  readonly permittedViewStepKeys = computed<string[]>(() => {
    const p = this.permissions();
    const keys: string[] = [];
    if (p.canViewOrganisation) keys.push('organisation');
    if (p.canViewAuthPerson) keys.push('authorized-person');
    if (p.canViewBank) keys.push('bank-details');
    return keys;
  });

  readonly permittedEditStepKeys = computed<string[]>(() => {
    const p = this.permissions();
    const keys: string[] = [];
    if (p.canEditOrganisation) keys.push('organisation');
    if (p.canEditAuthPerson) keys.push('authorized-person');
    if (p.canEditBank) keys.push('bank-details');
    return keys;
  });

  readonly savedStepKeys = computed(() => {
    const form = this.form();
    const records = this.records();
    return form ? formSteps(form).filter(s => hasSavedStep(s.key, records[s.key])).map(s => s.key) : [];
  });

  readonly values = computed<Record<string, OtrStepValues>>(() => {
    const form = this.form();
    const records = this.records();
    const all: Record<string, OtrStepValues> = {};
    if (form) for (const step of formSteps(form)) all[step.key] = initialStepValues(step, records[step.key]);
    return all;
  });

  readonly documents = computed(() => (this.form() ? documentsFrom(this.form()!, this.records()) : {}));

  openStart(): void {
    const p = this.permissions();
    if (p.canAddOrganisation) { this.openStep.emit(1); return; }
    if (p.canAddAuthPerson) { this.openStep.emit(2); return; }
    if (p.canAddBank) { this.openStep.emit(3); return; }
    this.openStep.emit(1);
  }

  openEdit(): void {
    const p = this.permissions();
    const s = this.regStatus();
    if (!this.submitted()) {
      if (p.canEditOrganisation && !s?.organisation) { this.editStep.emit(1); return; }
      if (p.canEditAuthPerson && !s?.authPerson) { this.editStep.emit(2); return; }
      if (p.canEditBank && !s?.bank) { this.editStep.emit(3); return; }
    }
    if (p.canEditOrganisation) { this.editStep.emit(1); return; }
    if (p.canEditAuthPerson) { this.editStep.emit(2); return; }
    if (p.canEditBank) { this.editStep.emit(3); return; }
    this.editStep.emit(this.nextStep());
  }
}
