import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { LoaderComponent } from '../../../shared/components/loader/loader.component';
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
  imports: [ButtonComponent, IconComponent, LoaderComponent, OtrReviewComponent],
  host: { class: 'flex flex-col gap-5' },
  template: `
    @let f = form();
    @let status = regStatus();

    @if (section() === 'header-inline') {
      <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pt-2.5 mt-2.5 border-t border-[#EEF0F2]">
        <!-- Status + Slim Progress + Reference Number -->
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 min-w-0">
          @if (submitted()) {
            <span class="inline-flex items-center gap-1 text-[12px] font-medium text-[#21834D]">
              <app-icon name="check" size="xs" />
              <span>Submitted</span>
            </span>
          } @else if (isSubmissionDue()) {
            <span class="inline-flex items-center rounded-full bg-[#FFFAEB] border border-[#FDE68A] px-2.5 py-0.5 text-[11.5px] font-medium text-[#946200]">
              Submission Due
            </span>
          } @else if (isDraft()) {
            <span class="inline-flex items-center rounded-full bg-[#FFFAEB] border border-[#FDE68A] px-2.5 py-0.5 text-[11.5px] font-medium text-[#946200]">
              In Draft
            </span>
          } @else {
            <span class="text-[12px] font-medium text-[#625663]">
              Not Started
            </span>
          }

          <div class="flex items-center gap-2 min-w-[130px]">
            <div
              class="h-[5px] w-24 rounded-full bg-[#EEF0F2] overflow-hidden"
              role="progressbar"
              [attr.aria-valuenow]="completion()"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Registration completion"
            >
              <div
                class="h-full rounded-full transition-all duration-300"
                [style.width.%]="completion()"
                [class.bg-[#21834D]]="submitted()"
                [class.bg-[#7C0E44]]="!submitted()"
              ></div>
            </div>
            <span class="text-[12px] font-medium text-[#25212A] tabular-nums">{{ completion() }}%</span>
          </div>

          @if (submitted() && reference(); as ref) {
            <span class="text-[12.5px] text-[#625663] tabular-nums break-all">
              Reference number: <strong class="font-medium text-[#25212A]">{{ ref }}</strong>
            </span>
          }
        </div>

        <!-- All Registration Actions -->
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          @if (canViewAny() && hasStarted()) {
            <button
              appButton
              id="otr-view-details-btn"
              variant="outline"
              size="sm"
              type="button"
              class="w-full sm:w-auto min-h-[44px] sm:min-h-[38px]"
              [attr.aria-expanded]="detailsOpen()"
              aria-controls="otr-inline-details"
              (click)="toggleDetails.emit()"
            >
              <span>{{ detailsOpen() ? 'Hide details' : 'View details' }}</span>
              <app-icon [name]="detailsOpen() ? 'chevron-up' : 'chevron-down'" size="xs" />
            </button>
          }

          @if (submitted() && f && savedStepKeys().length > 0) {
            <button
              appButton
              variant="outline"
              size="sm"
              type="button"
              class="w-full sm:w-auto min-h-[44px] sm:min-h-[38px]"
              (click)="downloadPdf.emit()"
            >
              <span>Download PDF</span>
            </button>
          }

          @if (!hasStarted() && canAddAny()) {
            <button
              appButton
              variant="primary"
              size="sm"
              type="button"
              class="w-full sm:w-auto min-h-[44px] sm:min-h-[38px]"
              (click)="openStart()"
            >
              <span>Start Registration</span>
            </button>
          }

          @if (hasStarted() && canEditAny()) {
            <button
              appButton
              [variant]="isSubmissionDue() ? 'outline' : 'primary'"
              size="sm"
              type="button"
              class="w-full sm:w-auto min-h-[44px] sm:min-h-[38px]"
              (click)="openEdit()"
            >
              <span>Edit registration form</span>
            </button>
          }

          @if (isSubmissionDue() && permissions().canSubmit) {
            <button
              appButton
              variant="primary"
              size="sm"
              type="button"
              class="w-full sm:w-auto min-h-[44px] sm:min-h-[38px]"
              (click)="openStep.emit(4)"
            >
              <span>Submit Registration</span>
            </button>
          }
        </div>
      </div>
    }

    @if (section() === 'all' || section() === 'header') {
      <!-- Compact Full-Width Organization Registration Header -->
      <section
        id="otr-registration-header"
        class="w-full bg-white border border-[#E2E4E8] rounded-[12px] p-4 sm:p-5 font-sans scroll-mt-24"
      >
        <div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <!-- Left: Title, Reference Number & Concise Note -->
          <div class="min-w-0 xl:max-w-[340px]">
            <div class="flex flex-wrap items-center gap-2.5">
              <h2 class="text-base sm:text-[17px] font-bold tracking-tight text-[#7C0E44]">
                Organization registration
              </h2>
              @if (submitted()) {
                <span class="inline-flex items-center gap-1 text-[12px] font-medium text-[#21834D]">
                  <app-icon name="check" size="xs" />
                  <span>Submitted</span>
                </span>
              } @else if (isSubmissionDue()) {
                <span class="inline-flex items-center rounded-full bg-[#FFFAEB] border border-[#FDE68A] px-2.5 py-0.5 text-[11.5px] font-medium text-[#946200]">
                  Submission Due
                </span>
              } @else if (isDraft()) {
                <span class="inline-flex items-center rounded-full bg-[#FFFAEB] border border-[#FDE68A] px-2.5 py-0.5 text-[11.5px] font-medium text-[#946200]">
                  In Draft
                </span>
              } @else {
                <span class="text-[12px] font-medium text-[#667085]">
                  Not Started
                </span>
              }
            </div>

            @if (submitted() && reference(); as ref) {
              <div class="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span class="text-[12px] text-[#667085]">Reference number</span>
                <span class="text-[13.5px] font-medium text-[#20242C] tabular-nums break-all">{{ ref }}</span>
              </div>
            } @else {
              <p class="mt-1 text-[13px] text-[#667085] leading-5">
                @if (isSubmissionDue()) {
                  All sections and documents are ready. Final submission is pending.
                } @else if (isDraft()) {
                  Saved in draft. Complete remaining sections and upload documents to submit.
                } @else {
                  {{ f?.description || 'Complete all registration steps to become eligible for submitting EOI.' }}
                }
              </p>
            }
          </div>

          <!-- Middle: Completion Progress -->
          <div class="w-full xl:w-[220px] shrink-0 space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-[12.5px]">
              <span class="font-medium text-[#20242C] tabular-nums">{{ completion() }}%</span>
              @if (!submitted()) {
                <span class="text-[#667085]">
                  @if (isSubmissionDue()) {
                    Ready to submit
                  } @else if (isDraft()) {
                    In progress
                  } @else {
                    Pending
                  }
                </span>
              }
            </div>
            <div
              class="h-[5px] w-full rounded-full bg-[#EEF0F2] overflow-hidden"
              role="progressbar"
              [attr.aria-valuenow]="completion()"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Organization registration completion"
            >
              <div
                class="h-full rounded-full transition-all duration-300"
                [style.width.%]="completion()"
                [class.bg-[#21834D]]="submitted()"
                [class.bg-[#7B1049]]="!submitted()"
              ></div>
            </div>
          </div>

          <!-- Right: All Registration Actions -->
          <div class="flex flex-wrap items-center justify-start xl:justify-end gap-2.5 shrink-0">
            @if (canViewAny() && hasStarted()) {
              <button
                appButton
                id="otr-view-details-btn"
                variant="outline"
                size="sm"
                type="button"
                class="w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
                [attr.aria-expanded]="detailsOpen()"
                aria-controls="otr-inline-details"
                (click)="toggleDetails.emit()"
              >
                <span>{{ detailsOpen() ? 'Hide details' : 'View details' }}</span>
                <app-icon [name]="detailsOpen() ? 'chevron-up' : 'chevron-down'" size="xs" />
              </button>
            }

            @if (submitted() && f && savedStepKeys().length > 0) {
              <button
                appButton
                variant="outline"
                size="sm"
                type="button"
                class="w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
                (click)="downloadPdf.emit()"
              >
                <span>Download PDF</span>
              </button>
            }

            @if (!hasStarted() && canAddAny()) {
              <button
                appButton
                variant="primary"
                size="sm"
                type="button"
                class="w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
                (click)="openStart()"
              >
                <span>Start Registration</span>
              </button>
            }

            @if (hasStarted() && canEditAny()) {
              <button
                appButton
                [variant]="isSubmissionDue() ? 'outline' : 'primary'"
                size="sm"
                type="button"
                class="w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
                (click)="openEdit()"
              >
                <span>Edit registration form</span>
              </button>
            }

            @if (isSubmissionDue() && permissions().canSubmit) {
              <button
                appButton
                variant="primary"
                size="sm"
                type="button"
                class="w-full sm:w-auto min-h-[44px] sm:min-h-[40px]"
                (click)="openStep.emit(4)"
              >
                <span>Submit Registration</span>
              </button>
            }
          </div>
        </div>
      </section>
    }

    @if ((section() === 'all' || section() === 'details') && detailsOpen()) {
      <!-- Expandable Organization Registration Details at the bottom of the Profile page -->
      <section
        id="otr-inline-details"
        class="bg-white border border-[#E2E4E8] rounded-[12px] p-4 sm:p-6 space-y-5 font-sans scroll-mt-24"
      >
        <div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EEF0F2]">
          <div class="min-w-0">
            <h3 class="text-base sm:text-[17px] font-bold tracking-tight text-[#7C0E44]">
              Organization registration details
            </h3>
            @if (reference(); as ref) {
              <p class="mt-1 text-[13px] text-[#667085] tabular-nums break-all">
                Reference number: <span class="font-medium text-[#20242C]">{{ ref }}</span>
              </p>
            } @else {
              <p class="mt-1 text-[13px] text-[#667085]">
                @if (canEditAny()) {
                  Review your saved sections below and update any permitted section.
                } @else if (submitted()) {
                  Submitted registration details (read-only).
                } @else {
                  Review your saved registration details below.
                }
              </p>
            }
          </div>

          <div class="flex flex-wrap items-center gap-2">
            @if (permissions().canEditOrganisation) {
              <button appButton variant="outline" size="xs" type="button" (click)="editStep.emit(1)">
                <span>Update Organisation</span>
              </button>
            }
            @if (permissions().canEditAuthPerson) {
              <button appButton variant="outline" size="xs" type="button" (click)="editStep.emit(2)">
                <span>Update Authorized Person</span>
              </button>
            }
            @if (permissions().canEditBank) {
              <button appButton variant="outline" size="xs" type="button" (click)="editStep.emit(3)">
                <span>Update Bank Details</span>
              </button>
            }
            <button
              appButton
              variant="outline"
              size="xs"
              type="button"
              (click)="toggleDetails.emit()"
            >
              <span>Collapse</span>
              <app-icon name="chevron-up" size="xs" />
            </button>
          </div>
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
          <p class="text-[13px] text-[#667085]">No saved details are available for your permitted Organization Registration Form sections yet.</p>
        }
      </section>
    }
  `
})
export class ProfileOtrCardComponent {
  readonly section = input<'all' | 'header' | 'header-inline' | 'details'>('all');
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
