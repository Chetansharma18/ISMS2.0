import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  BadgeVariant,
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  DropdownOption,
  FormInputComponent,
  IconComponent,
  ModalComponent,
  PageHeaderComponent,
  PageShellComponent,
  StatusBadgeComponent,
  StepperComponent,
  StepperStep,
  SwitchComponent,
  TableColumn,
  TableComponent,
  formatInr
} from '../../shared';
import { NotificationService } from '../../core/services/notification.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { formatDate } from '../../shared/utils/date.util';
import {
  MappedFinancialComponentRow,
  MappedSchemeDetails,
  SchemeInstallmentRule,
  SchemePaymentPolicyVersion
} from '../scheme-payments/models/scheme-payment.model';
import { SchemePaymentFoundationService } from '../scheme-payments/services/scheme-payment-foundation.service';
import { PaymentMilestoneCardComponent } from '../scheme-payments/components/payment-milestone-card.component';

export interface PolicyValidationIssue {
  step: number;
  field: string;
  message: string;
}

interface ComponentDisplayRow extends MappedFinancialComponentRow {
  rateDisplay: string;
}

const EDITOR_STEPS: StepperStep[] = [
  { label: 'Scheme & Policy Details', description: 'Scheme, dates & mapped rules' },
  { label: 'Installments & Eligibility', description: 'Ordered split & criteria' },
  { label: 'Claim Rules & Evidence', description: 'Deadlines, UC & evidence' },
  { label: 'Review & Publish', description: 'Schedule & batch preview' }
];

const ATTENDANCE_OPTIONS: DropdownOption[] = [
  { value: 'BIOMETRIC', label: 'Biometric Device Attendance' },
  { value: 'HYBRID', label: 'Hybrid (Biometric + Register)' },
  { value: 'MANUAL_REGISTER', label: 'Manual Attendance Register' }
];

const MISSED_CLAIM_OPTIONS: DropdownOption[] = [
  { value: 'ALLOW_WITH_LATE_FEE', label: 'Allow with Late Fee Penalty' },
  { value: 'CARRY_FORWARD_NEXT_INSTALLMENT', label: 'Carry Forward to Next Installment' },
  { value: 'FORFEIT', label: 'Forfeit Unclaimed Milestone' }
];

const MILESTONE_TRIGGER_OPTIONS: DropdownOption[] = [
  { value: 'Attendance Basis', label: 'Attendance Basis' },
  { value: 'Result Basis', label: 'Result Basis' },
  { value: 'Placement Basis', label: 'Placement Basis' }
];

const PENALTY_BASE_OPTIONS: DropdownOption[] = [
  { value: 'GROSS_INSTALLMENT', label: 'Gross Installment Amount' },
  { value: 'ELIGIBLE_CLAIM_AMOUNT', label: 'Eligible Claim Amount' },
  { value: 'PER_DAY_DELAY', label: 'Fixed Rate Per Day of Delay' }
];

function createEmptyInstallment(policyVersionId: string, schemeId: string, seq: number, defaultPct?: number): SchemeInstallmentRule {
  return {
    installmentRuleId: `${policyVersionId}-INST-${seq}`,
    policyVersionId,
    schemeId,
    sequence: seq,
    code: `INST_${seq}`,
    title: `Installment ${seq}`,
    percentage: defaultPct ?? (seq === 1 ? 50 : seq === 2 ? 50 : 0),
    eligibleTrigger: '',
    milestoneTriggers: [],
    milestoneThresholds: {},
    batchPhase: seq === 1 ? 'ONGOING_BATCH' : 'AFTER_BATCH',
    batchStartDate: '',
    batchDurationDays: 90,
    batchCompletionPercent: seq === 1 ? 50 : 100,
    batchEndDate: '',
    claimDeadlineDays: 30,
    thresholdPercent: 75,
    dependsOnPrevious: seq > 1,
    requiredDocuments: [
      {
        docTypeCode: 'TP_INVOICE',
        label: 'Signed Tax Invoice & Utilization Certificate',
        mandatory: true,
        acceptedExtensions: ['.pdf'],
        maxSizeMb: 5
      }
    ]
  };
}

@Component({
  selector: 'app-payment-policy-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    PageShellComponent,
    PageHeaderComponent,
    StepperComponent,
    FormInputComponent,
    DropdownComponent,
    SwitchComponent,
    ButtonComponent,
    IconComponent,
    StatusBadgeComponent,
    DetailFieldComponent,
    ModalComponent,
    PaymentMilestoneCardComponent
  ],
  template: `
    <app-page-shell>
      <app-page-header
        [title]="pageTitle()"
        [subtitle]="pageSubtitle()"
        [showBack]="true"
        backUrl="/admin/master/payment-master"
        [breadcrumbs]="[
          { label: 'Home', url: '/' },
          { label: 'Admin Master', url: '/admin/master/scheme' },
          { label: 'Payment Master', url: '/admin/master/payment-master' },
          { label: pageTitle() }
        ]"
      >
        <div headerActions class="flex items-center gap-2 flex-wrap">
          <app-status-badge [variant]="statusVariant(draft().status)">
            v{{ draft().versionNumber }} · {{ statusLabel(draft().status) }}
          </app-status-badge>
          @if (isReadOnly() && canCreate()) {
            <button appButton variant="primary" size="sm" type="button" (click)="createNewVersionFromCurrent()">
              <app-icon name="plus" size="xs" />
              <span>Create New Version</span>
            </button>
          }
        </div>
      </app-page-header>

      <div class="space-y-5 font-sans">
        <!-- Desktop Horizontal Stepper -->
        <div class="hidden md:block">
          <app-stepper
            variant="wizard"
            [steps]="steps"
            [currentStep]="currentStep()"
            (stepClick)="goToStep($event)"
          />
        </div>

        <!-- Mobile Compact Stepper -->
        <div class="md:hidden rounded-[10px] border border-[#EADCE2] bg-white p-3.5 space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-[#7C0E44]">Step {{ currentStep() }} of {{ steps.length }}</span>
            <span class="font-medium text-[#25212A]">{{ steps[currentStep() - 1].label }}</span>
          </div>
          <div class="grid grid-cols-4 gap-1.5">
            @for (step of steps; track step.label; let idx = $index) {
              <!-- ui-guard-allow: raw-button - compact mobile step progress pill -->
              <button
                type="button"
                (click)="goToStep(idx + 1)"
                class="h-2 rounded-full border-0 cursor-pointer transition-colors"
                [class.bg-[#7C0E44]]="currentStep() === idx + 1"
                [class.bg-[#D49A9A]]="currentStep() > idx + 1"
                [class.bg-[#F6E7EA]]="currentStep() < idx + 1"
                [attr.aria-label]="'Go to ' + step.label"
              ></button>
            }
          </div>
        </div>

        <!-- STEP 1: Scheme & Policy Details (Scheme, Effective From, Effective To) -->
        @if (currentStep() === 1) {
          <div class="rounded-[10px] border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-5">
            <div class="border-b border-[#EADCE2] pb-3.5">
              <h2 class="m-0 text-[18px] font-semibold text-[#7C0E44]">Scheme &amp; Policy Details</h2>
              <p class="m-0 mt-1 text-xs text-[#625663]">
                Select the scheme and effective validity period for this payment policy.
              </p>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div class="md:col-span-6">
                <label class="block text-xs sm:text-[12.5px] font-medium leading-[18px] text-[#25212A] mb-1">
                  Scheme <span class="text-rose-600 font-bold">*</span>
                </label>
                <app-dropdown
                  [searchable]="true"
                  [disabled]="isReadOnly() || mode() === 'edit-draft'"
                  [options]="schemeSelectOptions()"
                  [value]="draft().schemeId"
                  (valueChange)="requestSchemeChange($event)"
                />
              </div>
              <div class="md:col-span-3">
                <app-form-input
                  label="Effective From"
                  type="date"
                  [required]="true"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().effectiveFrom)"
                  (valueChange)="patchDraft({ effectiveFrom: $event })"
                />
              </div>
              <div class="md:col-span-3">
                <app-form-input
                  label="Effective To (Optional)"
                  type="date"
                  [disabled]="isReadOnly()"
                  [error]="dateRangeError()"
                  [value]="'' + (draft().effectiveTo || '')"
                  (valueChange)="patchDraft({ effectiveTo: $event || null })"
                />
              </div>
            </div>
          </div>
        }

        <!-- STEP 2: Installments & Eligibility (Ordered compact list, click to expand) -->
        @if (currentStep() === 2) {
          <div class="rounded-[10px] border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#EADCE2] pb-3.5">
              <div>
                <h2 class="m-0 text-[18px] font-semibold text-[#7C0E44]">Installments &amp; Eligibility</h2>
                <p class="m-0 mt-0.5 text-xs text-[#625663]">
                  Select an installment row to edit its criteria. Training split must total 100% to publish.
                </p>
              </div>
              <div class="flex items-center gap-3">
                <span
                  class="rounded-full px-3 py-1 text-xs font-semibold tabular-nums border"
                  [class.bg-[#E4F4E8]]="totalSplit() === 100"
                  [class.text-[#18733B]]="totalSplit() === 100"
                  [class.border-[#C3E8CC]]="totalSplit() === 100"
                  [class.bg-[#FCE8E8]]="totalSplit() !== 100"
                  [class.text-[#C62828]]="totalSplit() !== 100"
                  [class.border-[#F9C5C5]]="totalSplit() !== 100"
                >
                  Total Split: {{ totalSplit() }}%
                </span>
                @if (!isReadOnly()) {
                  <button
                    appButton
                    variant="outline"
                    size="sm"
                    type="button"
                    [disabled]="totalSplit() >= 100"
                    [title]="totalSplit() >= 100 ? 'Total installment share is already 100%' : 'Add Installment'"
                    (click)="addInstallment()"
                  >
                    <app-icon name="plus" size="xs" />
                    <span>Add Installment</span>
                  </button>
                }
              </div>
            </div>

            <div class="space-y-3">
              @for (row of draft().installmentRules; track row.installmentRuleId; let idx = $index) {
                @let rowErr = rowError(row, idx);
                @let isExpanded = expandedInstallmentIndex() === idx;
                <div
                  class="rounded-[10px] border transition-colors"
                  [class.border-[#C62828]]="!!rowErr"
                  [class.border-[#AA5E7A]]="!rowErr && isExpanded"
                  [class.border-[#EADCE2]]="!rowErr && !isExpanded"
                >
                  <!-- Collapsed Header Row (Peach when selected) -->
                  <div
                    (click)="toggleExpandInstallment(idx)"
                    class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 cursor-pointer rounded-t-[10px]"
                    [class.rounded-b-[10px]]="!isExpanded"
                    [class.bg-[#F2DACE]]="isExpanded"
                    [class.bg-[#FCF8FA]]="!isExpanded"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#7C0E44] text-xs font-semibold text-white shrink-0">
                        {{ idx + 1 }}
                      </span>
                      <span class="text-sm text-[#25212A] truncate">
                        {{ row.title || ('Installment ' + (idx + 1)) }} · {{ row.percentage }}% · {{ row.eligibleTrigger || 'Milestone not set' }}
                      </span>
                    </div>
                    <div class="flex items-center gap-3 shrink-0">
                      @if (rowErr) {
                        <span class="text-xs font-medium text-[#C62828]" role="alert">{{ rowErr }}</span>
                      }
                      @if (!isReadOnly() && draft().installmentRules.length > 2) {
                        <button
                          appButton
                          variant="ghost"
                          size="xs"
                          type="button"
                          (click)="$event.stopPropagation(); removeInstallment(idx)"
                          title="Remove installment"
                        >
                          <app-icon name="trash" size="xs" class="text-[#C62828]" />
                        </button>
                      }
                      <app-icon [name]="isExpanded ? 'chevron-up' : 'chevron-down'" size="sm" class="text-[#7C0E44]" />
                    </div>
                  </div>

                  <!-- Expanded Criteria Editor -->
                  @if (isExpanded) {
                    @let pickedMilestones = selectedMilestones(row);
                    @let phase = row.batchPhase ?? 'ONGOING_BATCH';
                    <div class="p-4 border-t border-[#EADCE2] bg-white space-y-4 rounded-b-[10px]">
                      <!-- Header Bar: Calculation Basis + Compact Ongoing/After Batch Toggle -->
                      <div class="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[#EADCE2] bg-[#FCF8FA] px-3.5 py-2 text-xs text-[#625663]">
                        <div>
                          <span class="font-semibold text-[#7C0E44]">Calculation Basis:</span>
                          {{ calculationBasisText(row) }}
                        </div>
                        <div class="inline-flex items-center rounded-lg border border-[#EADCE2] bg-white p-0.5 gap-0.5 shrink-0" role="group" aria-label="Batch Timing">
                          <!-- ui-guard-allow: raw-button - compact batch timing toggle -->
                          <button
                            type="button"
                            [disabled]="isReadOnly()"
                            (click)="onBatchPhaseChange(idx, 'ONGOING_BATCH')"
                            class="px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors border-0 cursor-pointer whitespace-nowrap"
                            [class.bg-[#7C0E44]]="phase === 'ONGOING_BATCH'"
                            [class.text-white]="phase === 'ONGOING_BATCH'"
                            [class.bg-transparent]="phase !== 'ONGOING_BATCH'"
                            [class.text-[#625663]]="phase !== 'ONGOING_BATCH'"
                          >
                            Ongoing Batch
                          </button>
                          <!-- ui-guard-allow: raw-button - compact batch timing toggle -->
                          <button
                            type="button"
                            [disabled]="isReadOnly()"
                            (click)="onBatchPhaseChange(idx, 'AFTER_BATCH')"
                            class="px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors border-0 cursor-pointer whitespace-nowrap"
                            [class.bg-[#7C0E44]]="phase === 'AFTER_BATCH'"
                            [class.text-white]="phase === 'AFTER_BATCH'"
                            [class.bg-transparent]="phase !== 'AFTER_BATCH'"
                            [class.text-[#625663]]="phase !== 'AFTER_BATCH'"
                          >
                            After Batch
                          </button>
                        </div>
                      </div>

                      <!-- Row 1: Installment Label + Share (%) -->
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <app-form-input
                          label="Installment Label"
                          [required]="true"
                          [disabled]="isReadOnly()"
                          [value]="'' + (row.title)"
                          (valueChange)="updateInstallment(idx, { title: $event })"
                        />
                        <app-form-input
                          label="Share (%)"
                          type="number"
                          [required]="true"
                          [disabled]="isReadOnly()"
                          [value]="'' + (row.percentage)"
                          (valueChange)="onShareChange(idx, +$event)"
                        />
                      </div>

                      <!-- Row 2: Milestone Multi-Select + Batch Duration + Claim Deadline -->
                      <div class="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
                        <div class="md:col-span-6">
                          <label class="block text-xs sm:text-[12.5px] font-medium leading-[18px] text-[#25212A] mb-1">
                            Milestone / Trigger <span class="text-rose-600 font-bold">*</span>
                          </label>
                          <app-dropdown
                            placeholder="Select one or more milestones"
                            [multiple]="true"
                            [disabled]="isReadOnly()"
                            [options]="milestoneOptionsForRow(row)"
                            [values]="pickedMilestones"
                            (valuesChange)="onMilestonesChange(idx, $event)"
                          />
                        </div>
                        <div class="md:col-span-3">
                          <app-form-input
                            label="Batch Duration Completion (%)"
                            type="number"
                            placeholder="e.g. 50"
                            [required]="true"
                            [disabled]="isReadOnly() || phase === 'AFTER_BATCH'"
                            [value]="'' + (phase === 'AFTER_BATCH' ? 100 : (row.batchCompletionPercent ?? 50))"
                            (valueChange)="onBatchCompletionPercentChange(idx, +$event)"
                          />
                          <p class="m-0 mt-1 text-[11px] text-[#625663]">
                            {{ phase === 'AFTER_BATCH'
                              ? 'Unlocks after batch end date (100%).'
                              : 'Ready to claim at ' + (row.batchCompletionPercent ?? 50) + '% of batch duration.' }}
                          </p>
                        </div>
                        <div class="md:col-span-3">
                          <app-form-input
                            label="Claim Deadline (Days)"
                            type="number"
                            [required]="true"
                            [disabled]="isReadOnly()"
                            [value]="'' + (row.claimDeadlineDays)"
                            (valueChange)="updateInstallment(idx, { claimDeadlineDays: +$event })"
                          />
                        </div>
                      </div>

                      <!-- Row 3: Dynamic Milestone Thresholds (disabled until at least 1 milestone is selected) -->
                      @if (pickedMilestones.length === 0) {
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          <app-form-input
                            label="Threshold (%)"
                            type="number"
                            placeholder="Select a milestone first"
                            [disabled]="true"
                            [value]="''"
                          />
                        </div>
                      } @else {
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          @for (ms of pickedMilestones; track ms) {
                            <app-form-input
                              [label]="ms + ' Threshold (%)'"
                              type="number"
                              [disabled]="isReadOnly()"
                              [value]="'' + milestoneThresholdValue(row, ms)"
                              (valueChange)="onMilestoneThresholdChange(idx, ms, +$event)"
                            />
                          }
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        }

        <!-- STEP 3: Claim Rules & Evidence (Organized by installment + UC link validity) -->
        @if (currentStep() === 3) {
          <div class="rounded-[10px] border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-6">
            <div>
              <h2 class="m-0 text-[18px] font-semibold text-[#7C0E44]">Claim Rules &amp; Evidence</h2>
              <p class="m-0 mt-1 text-xs text-[#625663]">
                Configure scheme claim deadlines, UC template, independent UC link validity, and per-installment supporting documents.
              </p>

              <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <app-form-input
                  label="Scheme Claim Window (Days)"
                  type="number"
                  [required]="true"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().maxClaimWindowDays)"
                  (valueChange)="patchDraft({ maxClaimWindowDays: +$event })"
                />
                <app-dropdown
                  label="Missed-Claim Treatment"
                  [disabled]="isReadOnly()"
                  [options]="missedClaimOptions"
                  [value]="draft().missedClaimTreatment || 'ALLOW_WITH_LATE_FEE'"
                  (valueChange)="patchDraft({ missedClaimTreatment: $any($event) })"
                />
                @if ((draft().missedClaimTreatment || 'ALLOW_WITH_LATE_FEE') === 'ALLOW_WITH_LATE_FEE') {
                  <app-form-input
                    label="Late Cutoff Grace (Days)"
                    type="number"
                    [disabled]="isReadOnly()"
                    [value]="'' + (draft().lateCutoffDays ?? 15)"
                    (valueChange)="patchDraft({ lateCutoffDays: +$event })"
                  />
                }
                <app-form-input
                  label="Max Auditor Query Rounds"
                  type="number"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().maxQueryCount ?? 2)"
                  (valueChange)="patchDraft({ maxQueryCount: +$event })"
                />
                @if ((draft().maxQueryCount ?? 2) > 0) {
                  <app-form-input
                    label="Query Response Window (Days)"
                    type="number"
                    [disabled]="isReadOnly()"
                    [value]="'' + (draft().queryResponseDays ?? 10)"
                    (valueChange)="patchDraft({ queryResponseDays: +$event })"
                  />
                }
                <app-dropdown
                  label="Penalty Calculation Base"
                  [disabled]="isReadOnly()"
                  [options]="penaltyBaseOptions"
                  [value]="draft().penaltyCalculationBase || 'GROSS_INSTALLMENT'"
                  (valueChange)="patchDraft({ penaltyCalculationBase: $any($event) })"
                />
              </div>

              <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <app-form-input
                  label="Utilization Certificate (UC) Template"
                  [required]="true"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().ucTemplateName || 'GFR-12A Standard UC Template')"
                  (valueChange)="patchDraft({ ucTemplateName: $event })"
                />
                <app-form-input
                  label="UC Document-Link Validity (Days, independent of claim deadline)"
                  type="number"
                  [required]="true"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().ucLinkValidityDays ?? 30)"
                  (valueChange)="patchDraft({ ucLinkValidityDays: +$event })"
                />
              </div>

              <div class="mt-4">
                <app-switch
                  [checked]="draft().allowCombinedClaims"
                  [disabled]="isReadOnly()"
                  label="Permit Combined Claims (bundle multiple eligible installments into one request)"
                  (toggled)="patchDraft({ allowCombinedClaims: !draft().allowCombinedClaims })"
                />
              </div>
            </div>

            <!-- Per-Installment Requirements Summary -->
            <div class="border-t border-[#EADCE2] pt-5 space-y-3">
              <h3 class="m-0 text-[15px] font-semibold text-[#7C0E44]">Requirements by Installment</h3>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                @for (rule of draft().installmentRules; track rule.installmentRuleId) {
                  <div class="rounded-[10px] border border-[#EADCE2] bg-[#FCF8FA] p-4 space-y-1.5 text-xs">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-[#7C0E44]">{{ rule.sequence }}. {{ rule.title }} ({{ rule.percentage }}%)</span>
                      <span class="text-[#625663]">Deadline: {{ rule.claimDeadlineDays }} days</span>
                    </div>
                    <p class="m-0 text-[#25212A]">Milestone: {{ rule.eligibleTrigger || 'Not configured' }}</p>
                    <p class="m-0 text-[#625663]">UC Format: {{ draft().ucTemplateName || 'GFR-12A' }}</p>
                    <p class="m-0 text-[#625663]">
                      Supporting Docs: {{ docLabels(rule) }}
                    </p>
                  </div>
                }
              </div>
            </div>
          </div>
        }

        <!-- STEP 4: Review & Publish -->
        @if (currentStep() === 4) {
          <div class="space-y-5">
            @if (validationIssues().length > 0) {
              <div class="rounded-[10px] border border-[#F9C5C5] bg-[#FCE8E8] p-4 space-y-2" role="alert">
                <h3 class="m-0 text-sm font-semibold text-[#C62828]">Publication Blockers</h3>
                <ul class="m-0 pl-4 space-y-1 text-xs text-[#C62828]">
                  @for (issue of validationIssues(); track $index) {
                    <li>
                      <!-- ui-guard-allow: raw-button - inline step jump link inside alert -->
                      <button
                        type="button"
                        class="underline font-semibold cursor-pointer bg-transparent border-0 p-0 text-[#C62828]"
                        (click)="goToStep(issue.step)"
                      >
                        Step {{ issue.step }} ({{ issue.field }}):
                      </button>
                      {{ issue.message }}
                    </li>
                  }
                </ul>
              </div>
            }

            <div class="rounded-[10px] border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="m-0 text-[18px] font-semibold text-[#7C0E44]">Scheme &amp; Effective Dates</h2>
                @if (!isReadOnly()) {
                  <button appButton variant="outline" size="xs" type="button" (click)="goToStep(1)">Edit</button>
                }
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-[10px] border border-[#EADCE2] bg-[#FCF8FA] p-4">
                <app-detail-field label="Scheme" [value]="draft().schemeName" />
                <app-detail-field label="Effective From" [value]="formatDay(draft().effectiveFrom)" />
                <app-detail-field label="Effective To" [value]="draft().effectiveTo ? formatDay(draft().effectiveTo!) : 'Open-ended'" />
                <app-detail-field label="Combined Claims" [value]="draft().allowCombinedClaims ? 'Permitted' : 'Not Permitted'" />
                <app-detail-field label="Claim Window" [value]="draft().maxClaimWindowDays + ' days'" />
                <app-detail-field label="UC Link Validity (Independent)" [value]="(draft().ucLinkValidityDays ?? 30) + ' days'" />
              </div>

              <div class="flex items-center justify-between gap-2 pt-2">
                <h3 class="m-0 text-[15px] font-semibold text-[#7C0E44]">Installment Schedule</h3>
                @if (!isReadOnly()) {
                  <div class="flex items-center gap-2">
                    <button appButton variant="outline" size="xs" type="button" (click)="goToStep(2)">Edit Split</button>
                    <button appButton variant="outline" size="xs" type="button" (click)="goToStep(3)">Edit Rules</button>
                  </div>
                }
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                @for (rule of draft().installmentRules; track rule.installmentRuleId; let idx = $index) {
                  @let err = rowError(rule, idx);
                  <div class="rounded-[10px] border p-3.5 bg-white space-y-1.5" [class.border-[#C62828]]="!!err" [class.border-[#EADCE2]]="!err">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-xs text-[#25212A]">{{ rule.sequence }}. {{ rule.title }}</span>
                      <span class="rounded-full bg-[#F8EDF1] px-2 py-0.5 text-xs font-semibold text-[#7C0E44] tabular-nums">
                        {{ rule.percentage }}%
                      </span>
                    </div>
                    <p class="m-0 text-[11px] text-[#625663]">Trigger: {{ rule.eligibleTrigger || 'Missing trigger' }}</p>
                    <p class="m-0 text-[11px] text-[#625663]">Window: {{ rule.claimDeadlineDays }}d · UC: {{ draft().ucTemplateName || 'Standard UC' }}</p>
                    <p class="m-0 text-[11px] text-[#625663]">Basis: {{ calculationBasisText(rule) }}</p>
                    @if (err) {
                      <p class="m-0 text-[11px] font-semibold text-[#C62828]">{{ err }}</p>
                    }
                  </div>
                }
              </div>
            </div>

            <!-- Batch / TP Milestone Preview -->
            <div class="rounded-[10px] border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 class="m-0 text-[18px] font-semibold text-[#7C0E44]">TP Milestone Preview</h2>
                  @if (previewScenario(); as sc) {
                    <p class="m-0 mt-0.5 text-xs text-[#625663]">
                      @if (sc.assignment?.sanctionReference) {
                        Sanction Ref: <strong class="text-[#25212A]">{{ sc.assignment!.sanctionReference }}</strong> ·
                      }
                      Batch: <strong class="text-[#25212A]">{{ sc.milestones[0]?.batchCode || sc.assignment?.batchId || 'Preview' }}</strong>
                    </p>
                  }
                </div>
                <div class="w-full sm:w-80">
                  <app-dropdown
                    [options]="scenarioSelectOptions()"
                    [value]="selectedScenarioId()"
                    (valueChange)="selectedScenarioId.set($any($event))"
                  />
                </div>
              </div>

              @if (previewScenario(); as sc) {
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                  @for (milestone of sc.milestones; track milestone.installmentRuleId) {
                    <app-payment-milestone-card [milestone]="milestone" />
                  }
                </div>
              }
            </div>
          </div>
        }

        <!-- Footer Navigation -->
        <div class="flex flex-wrap items-center justify-between gap-3 pt-2 pb-4">
          <div class="flex items-center gap-2">
            @if (currentStep() > 1) {
              <button appButton variant="outline" size="md" type="button" (click)="goToStep(currentStep() - 1)">
                Back
              </button>
            } @else {
              <button appButton variant="outline" size="md" type="button" (click)="goBack()">
                Back to Master
              </button>
            }
          </div>

          <div class="flex flex-wrap items-center gap-2">
            @if (!isReadOnly()) {
              <button appButton variant="outline" size="md" type="button" (click)="saveDraft()">
                Save Draft
              </button>
            }
            @if (currentStep() < 4) {
              <button appButton variant="primary" size="md" type="button" (click)="goToStep(currentStep() + 1)">
                Continue
              </button>
            } @else if (!isReadOnly()) {
              <button
                appButton
                variant="primary"
                size="md"
                type="button"
                [disabled]="validationIssues().length > 0"
                (click)="publish()"
              >
                Publish Policy
              </button>
            }
          </div>
        </div>
      </div>

      <!-- Modal: Confirm Scheme Switch when Installments were edited -->
      @if (pendingSchemeSwitch(); as nextSchemeId) {
        <app-modal
          title="Change Selected Scheme?"
          subtitle="Switching the scheme will refresh mapped details and replace unpersisted installment rules."
          size="sm"
          (close)="cancelSchemeSwitch()"
        >
          <p class="m-0 text-xs text-[#625663]">
            You have edited installment rules for <strong class="text-[#25212A]">{{ draft().schemeName }}</strong>.
            Do you want to discard those edits and switch to the newly selected scheme?
          </p>
          <ng-container modalFooter>
            <button appButton variant="outline" type="button" (click)="cancelSchemeSwitch()">Keep Current Scheme</button>
            <button appButton variant="primary" type="button" (click)="confirmSchemeSwitch(nextSchemeId)">Discard &amp; Switch</button>
          </ng-container>
        </app-modal>
      }
    </app-page-shell>
  `
})
export class PaymentPolicyEditorComponent {
  readonly foundation = inject(SchemePaymentFoundationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly tableAccess = inject(TableAccessService);
  private readonly destroyRef = inject(DestroyRef);

  readonly steps = EDITOR_STEPS;
  readonly attendanceOptions = ATTENDANCE_OPTIONS;
  readonly milestoneTriggerOptions = MILESTONE_TRIGGER_OPTIONS;
  readonly missedClaimOptions = MISSED_CLAIM_OPTIONS;
  readonly penaltyBaseOptions = PENALTY_BASE_OPTIONS;

  milestoneOptionsFor(current?: string): DropdownOption[] {
    const val = (current ?? '').trim();
    if (!val) return this.milestoneTriggerOptions;
    const exists = this.milestoneTriggerOptions.some(
      o => (typeof o === 'string' ? o : o.value) === val
    );
    return exists ? this.milestoneTriggerOptions : [{ value: val, label: val }, ...this.milestoneTriggerOptions];
  }

  readonly mode = signal<'create' | 'edit-draft' | 'view-published'>('create');
  readonly currentStep = signal<number>(1);
  readonly expandedInstallmentIndex = signal<number>(0);
  readonly selectedScenarioId = signal<string>('samarth-halfway');
  readonly installmentRulesDirty = signal<boolean>(false);
  readonly pendingSchemeSwitch = signal<string | null>(null);
  private schemeLoadSeq = 0;

  readonly draft = signal<SchemePaymentPolicyVersion>(this.buildBlankPolicy('SCH-SAMARTH-01'));
  readonly mappedDetails = signal<MappedSchemeDetails | null>(
    this.foundation.getMappedSchemeDetails('SCH-SAMARTH-01')
  );

  readonly isReadOnly = computed(() => this.mode() === 'view-published' || this.draft().status !== 'DRAFT');
  readonly canCreate = computed(
    () =>
      !this.tableAccess.loaded() ||
      this.tableAccess.can('PaymentPolicies', 'POST') ||
      (this.foundation.isPreviewMode() && !this.tableAccess.table('PaymentPolicies'))
  );

  readonly pageTitle = computed(() => {
    if (this.mode() === 'view-published') return 'View Payment Policy';
    if (this.mode() === 'edit-draft') return 'Edit Payment Policy';
    return 'Create Payment Policy';
  });

  readonly pageSubtitle = computed(
    () => `${this.draft().schemeName} · v${this.draft().versionNumber} · ${this.statusLabel(this.draft().status)}`
  );

  readonly componentTableColumns = computed<TableColumn<ComponentDisplayRow>[]>(() => {
    const hasCategories = this.mappedDetails()?.hasCategorySpecificRates ?? false;
    const cols: TableColumn<ComponentDisplayRow>[] = [
      { key: 'component', label: 'Component', width: 'min-w-[180px]' }
    ];
    if (hasCategories) {
      cols.push({ key: 'applicability', label: 'Applicability', width: 'min-w-[140px]' });
    }
    cols.push(
      { key: 'rateDisplay', label: 'Approved Rate or Cap', type: 'custom', align: 'right', width: 'min-w-[200px]' },
      { key: 'unit', label: 'Unit', width: 'min-w-[140px]' },
      { key: 'source', label: 'Source', width: 'min-w-[220px]' }
    );
    return cols;
  });

  readonly componentTableRows = computed<ComponentDisplayRow[]>(() => {
    const details = this.mappedDetails();
    if (!details) return [];
    return details.components.map(c => ({
      ...c,
      rateDisplay: this.rateDisplayText(c)
    }));
  });

  readonly schemeSelectOptions = computed<DropdownOption[]>(() => {
    const map = new Map<string, string>();
    for (const p of this.foundation.policies()) map.set(p.schemeId, `${p.schemeName} (${p.schemeCode})`);
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  });

  readonly scenarioSelectOptions = computed<DropdownOption[]>(() =>
    this.foundation.scenarios().map(s => ({ value: s.scenarioId, label: s.label }))
  );

  readonly previewScenario = computed(() =>
    this.foundation.scenarios().find(s => s.scenarioId === this.selectedScenarioId()) ?? this.foundation.scenarios()[0] ?? null
  );

  readonly totalSplit = computed(() =>
    this.draft().installmentRules.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0)
  );

  readonly dateRangeError = computed(() => {
    const d = this.draft();
    if (d.effectiveTo && d.effectiveFrom && d.effectiveTo < d.effectiveFrom) {
      return 'Effective To cannot be earlier than Effective From.';
    }
    return '';
  });

  readonly validationIssues = computed<PolicyValidationIssue[]>(() => {
    const d = this.draft();
    const issues: PolicyValidationIssue[] = [];

    if (!d.schemeId) issues.push({ step: 1, field: 'Scheme', message: 'Select a scheme.' });
    if (!d.effectiveFrom) issues.push({ step: 1, field: 'Effective From', message: 'Effective date is required.' });
    if (this.dateRangeError()) issues.push({ step: 1, field: 'Effective To', message: this.dateRangeError() });

    if (this.totalSplit() !== 100) {
      issues.push({ step: 2, field: 'Installment Split', message: `Total split must equal 100% (currently ${this.totalSplit()}%).` });
    }
    d.installmentRules.forEach((r, idx) => {
      const err = this.rowError(r, idx);
      if (err) issues.push({ step: 2, field: `Installment ${idx + 1}`, message: err });
    });

    if (!d.maxClaimWindowDays || d.maxClaimWindowDays <= 0) {
      issues.push({ step: 3, field: 'Claim Window', message: 'Claim window must be greater than 0 days.' });
    }
    if (!d.ucLinkValidityDays || d.ucLinkValidityDays <= 0) {
      issues.push({ step: 3, field: 'UC Link Validity', message: 'UC link validity must be greater than 0 days.' });
    }
    return issues;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const policyId = params.get('policyVersionId');
      const isEdit = this.route.snapshot.url.some(seg => seg.path === 'edit');

      if (policyId) {
        const found = this.foundation.getPolicyById(policyId);
        if (found) {
          this.draft.set(structuredClone(found));
          this.mode.set(found.status === 'DRAFT' && isEdit ? 'edit-draft' : 'view-published');
          this.refreshMappedDetails(found.schemeId);
          return;
        }
      }
      const schemeId = this.route.snapshot.queryParamMap.get('schemeId') || 'SCH-SAMARTH-01';
      this.draft.set(this.buildBlankPolicy(schemeId));
      this.mode.set('create');
      this.refreshMappedDetails(schemeId);
    });
  }

  private buildBlankPolicy(schemeId: string): SchemePaymentPolicyVersion {
    const ref = this.foundation.policies().find(p => p.schemeId === schemeId);
    const id = `POL-DRAFT-${Date.now().toString().slice(-5)}`;
    // Do not invent payoutBasis or ₹45/hr financialComponents defaults on new drafts.
    return {
      policyVersionId: id,
      schemeId,
      schemeCode: ref?.schemeCode || 'SCHEME',
      schemeName: ref?.schemeName || 'Selected Scheme',
      schemeCategory: ref?.schemeCategory || '',
      versionNumber: (ref?.versionNumber ?? 0) + 1,
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: null,
      allowCombinedClaims: false,
      maxClaimWindowDays: 45,
      lateCutoffDays: 15,
      ucTemplateName: 'GFR-12A Standard UC Template',
      ucLinkValidityDays: 30,
      missedClaimTreatment: 'ALLOW_WITH_LATE_FEE',
      maxQueryCount: 2,
      queryResponseDays: 10,
      penaltyCalculationBase: 'GROSS_INSTALLMENT',
      status: 'DRAFT',
      installmentRules: [createEmptyInstallment(id, schemeId, 1), createEmptyInstallment(id, schemeId, 2)]
    };
  }

  goToStep(step: number): void {
    if (step >= 1 && step <= 4) this.currentStep.set(step);
  }

  goBack(): void {
    void this.router.navigate(['/admin/master/payment-master']);
  }

  patchDraft(patch: Partial<SchemePaymentPolicyVersion>): void {
    this.draft.update(d => ({ ...d, ...patch }));
  }

  requestSchemeChange(schemeId: string): void {
    if (!schemeId || schemeId === this.draft().schemeId) return;
    if (this.installmentRulesDirty()) {
      this.pendingSchemeSwitch.set(schemeId);
      return;
    }
    this.applySchemeChange(schemeId);
  }

  confirmSchemeSwitch(schemeId: string): void {
    this.pendingSchemeSwitch.set(null);
    this.installmentRulesDirty.set(false);
    this.applySchemeChange(schemeId);
  }

  cancelSchemeSwitch(): void {
    this.pendingSchemeSwitch.set(null);
  }

  private applySchemeChange(schemeId: string): void {
    // Clear previous scheme details immediately so stale values never linger.
    this.mappedDetails.set(null);
    const ref = this.foundation.policies().find(p => p.schemeId === schemeId);
    this.patchDraft({
      schemeId,
      schemeCode: ref?.schemeCode || 'SCHEME',
      schemeName: ref?.schemeName || schemeId,
      schemeCategory: ref?.schemeCategory || ''
    });
    this.refreshMappedDetails(schemeId);
  }

  private refreshMappedDetails(schemeId: string): void {
    const seq = ++this.schemeLoadSeq;
    const resolved = this.foundation.getMappedSchemeDetails(schemeId);
    if (seq !== this.schemeLoadSeq) return;
    this.mappedDetails.set(resolved);
  }

  toggleExpandInstallment(index: number): void {
    this.expandedInstallmentIndex.set(this.expandedInstallmentIndex() === index ? -1 : index);
  }

  addInstallment(): void {
    const remaining = Math.max(0, 100 - this.totalSplit());
    if (remaining <= 0) {
      this.notifications.show({
        type: 'warning',
        message: 'Total installment share is already 100%. Reduce an existing share before adding another.'
      });
      return;
    }
    const d = this.draft();
    const seq = d.installmentRules.length + 1;
    this.installmentRulesDirty.set(true);
    this.patchDraft({
      installmentRules: [...d.installmentRules, createEmptyInstallment(d.policyVersionId, d.schemeId, seq, remaining)]
    });
    this.expandedInstallmentIndex.set(seq - 1);
  }

  onShareChange(index: number, rawPct: number): void {
    const clean = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 0;
    const otherTotal = this.draft().installmentRules
      .filter((_, i) => i !== index)
      .reduce((sum, r) => sum + (Number(r.percentage) || 0), 0);
    const maxAllowed = Math.max(0, 100 - otherTotal);
    const clamped = Math.min(clean, maxAllowed);
    if (clean > maxAllowed) {
      this.notifications.show({
        type: 'warning',
        message: `Total installment share cannot exceed 100%. Adjusted to ${clamped}%.`
      });
    }
    this.updateInstallment(index, { percentage: clamped });
  }

  selectedMilestones(row: SchemeInstallmentRule): string[] {
    if (row.milestoneTriggers && row.milestoneTriggers.length > 0) {
      return [...row.milestoneTriggers];
    }
    const raw = (row.eligibleTrigger ?? '').trim();
    if (!raw) return [];
    return raw.split(/\s*\+\s*/).map(s => s.trim()).filter(Boolean);
  }

  milestoneOptionsForRow(row: SchemeInstallmentRule): DropdownOption[] {
    const selected = this.selectedMilestones(row);
    const known = new Set(this.milestoneTriggerOptions.map(o => (typeof o === 'string' ? o : o.value)));
    const extras: DropdownOption[] = selected
      .filter(s => !known.has(s))
      .map(s => ({ value: s, label: s }));
    return [...extras, ...this.milestoneTriggerOptions];
  }

  onMilestonesChange(index: number, values: string[]): void {
    const row = this.draft().installmentRules[index];
    const clean = values.map(v => v.trim()).filter(Boolean);
    const nextThresholds: Record<string, number> = {};
    for (const ms of clean) {
      nextThresholds[ms] = this.milestoneThresholdValue(row, ms);
    }
    this.updateInstallment(index, {
      milestoneTriggers: clean,
      milestoneThresholds: nextThresholds,
      eligibleTrigger: clean.join(' + '),
      thresholdPercent: clean.length > 0 ? nextThresholds[clean[0]] : undefined
    });
  }

  milestoneThresholdValue(row: SchemeInstallmentRule, milestone: string): number {
    const existing = row.milestoneThresholds?.[milestone];
    if (typeof existing === 'number' && Number.isFinite(existing)) return existing;
    return row.thresholdPercent ?? 75;
  }

  onMilestoneThresholdChange(index: number, milestone: string, value: number): void {
    const row = this.draft().installmentRules[index];
    const clean = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
    const nextThresholds = { ...(row.milestoneThresholds ?? {}), [milestone]: clean };
    const picked = this.selectedMilestones(row);
    this.updateInstallment(index, {
      milestoneThresholds: nextThresholds,
      thresholdPercent: picked[0] === milestone ? clean : row.thresholdPercent ?? clean
    });
  }

  onBatchPhaseChange(index: number, phase: 'ONGOING_BATCH' | 'AFTER_BATCH'): void {
    const row = this.draft().installmentRules[index];
    const pct = phase === 'AFTER_BATCH' ? 100 : (row.batchCompletionPercent && row.batchCompletionPercent < 100 ? row.batchCompletionPercent : 50);
    this.updateInstallment(index, {
      batchPhase: phase,
      batchCompletionPercent: pct
    });
  }

  onBatchCompletionPercentChange(index: number, pct: number): void {
    const clean = Number.isFinite(pct) ? Math.max(1, Math.min(100, Math.round(pct))) : 50;
    this.updateInstallment(index, { batchCompletionPercent: clean });
  }

  removeInstallment(index: number): void {
    this.installmentRulesDirty.set(true);
    const rules = this.draft().installmentRules
      .filter((_, i) => i !== index)
      .map((r, i) => ({ ...r, sequence: i + 1, code: `INST_${i + 1}` }));
    this.patchDraft({ installmentRules: rules });
    this.expandedInstallmentIndex.set(Math.max(0, index - 1));
  }

  updateInstallment(index: number, patch: Partial<SchemeInstallmentRule>): void {
    this.installmentRulesDirty.set(true);
    const rules = this.draft().installmentRules.map((r, i) => (i === index ? { ...r, ...patch } : r));
    this.patchDraft({ installmentRules: rules });
  }

  rowError(row: SchemeInstallmentRule, index: number): string {
    if (!row.title?.trim()) return `Row ${index + 1}: Label is required.`;
    if (!row.percentage || row.percentage <= 0 || row.percentage > 100) {
      return `Row ${index + 1}: Share must be between 1% and 100%.`;
    }
    if (!row.eligibleTrigger?.trim()) return `Row ${index + 1}: Milestone trigger is required.`;
    if (!row.claimDeadlineDays || row.claimDeadlineDays <= 0) {
      return `Row ${index + 1}: Claim deadline must be > 0 days.`;
    }
    return '';
  }

  calculationBasisText(rule: SchemeInstallmentRule): string {
    const details = this.mappedDetails();
    const basis = details?.payoutBasisLabel || 'approved scheme training cost';
    return `${rule.percentage}% of ${basis}`;
  }

  docLabels(rule: SchemeInstallmentRule): string {
    if (!rule.requiredDocuments.length) return 'None specified';
    return rule.requiredDocuments.map(d => d.label).join(', ');
  }

  rateDisplayText(row: MappedFinancialComponentRow): string {
    if (row.state === 'RESOLVED_FROM_IPA') return 'Resolved from the batch’s approved IPA';
    if (row.state === 'NOT_APPLICABLE') return 'Not applicable';
    if (row.state === 'MAPPING_UNAVAILABLE') return 'Mapping unavailable';
    return this.formatRate(row.rateOrCap);
  }

  formatRate(value: number | null): string {
    return value === null ? '—' : formatInr(value);
  }

  payoutBasisText(basis: string): string {
    if (basis === 'PER_TRAINEE_HOUR') return 'Per Trainee Hour';
    if (basis === 'OUTCOME_LINKED') return 'Outcome Linked';
    return 'Fixed Tranche (% of Sanctioned Cost)';
  }

  saveDraft(): void {
    const saved = this.foundation.saveDraftPolicy(this.draft());
    this.draft.set(structuredClone(saved));
    this.mode.set('edit-draft');
    this.installmentRulesDirty.set(false);
    this.notifications.show({
      type: 'info',
      message: `Draft policy v${saved.versionNumber} saved in preview mode.`
    });
  }

  publish(): void {
    if (this.validationIssues().length > 0) {
      this.notifications.show({
        type: 'error',
        message: 'Resolve all validation issues before publishing the policy.'
      });
      return;
    }
    const published = this.foundation.publishPolicy(this.draft());
    this.draft.set(structuredClone(published));
    this.mode.set('view-published');
    this.installmentRulesDirty.set(false);
    this.notifications.show({
      type: 'info',
      message: `Policy v${published.versionNumber} published in preview mode (live publish activates when backend API is connected).`
    });
  }

  createNewVersionFromCurrent(): void {
    const created = this.foundation.createNewDraftFromPublished(this.draft().policyVersionId);
    if (!created) return;
    void this.router.navigate(['/admin/master/payment-master', created.policyVersionId, 'edit']);
  }

  formatDay(value: string | undefined): string {
    return value ? formatDate(value) : '—';
  }

  statusLabel(status: SchemePaymentPolicyVersion['status']): string {
    if (status === 'ACTIVE') return 'Active';
    if (status === 'DRAFT') return 'Draft';
    return 'Archived';
  }

  statusVariant(status: SchemePaymentPolicyVersion['status']): BadgeVariant {
    if (status === 'ACTIVE') return 'success';
    if (status === 'DRAFT') return 'warning';
    return 'neutral';
  }
}
