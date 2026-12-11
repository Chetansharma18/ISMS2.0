import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  BadgeVariant,
  ButtonComponent,
  DetailFieldComponent,
  DropdownComponent,
  DropdownOption,
  FormInputComponent,
  FormSectionComponent,
  IconComponent,
  StatusBadgeComponent,
  StepperComponent,
  StepperStep,
  SubPageComponent,
  SwitchComponent
} from '../../shared';
import { NotificationService } from '../../core/services/notification.service';
import { TableAccessService } from '../../core/permissions/table-access.service';
import { formatDate } from '../../shared/utils/date.util';
import {
  AttendanceBasis,
  MissedClaimTreatment,
  PayoutBasis,
  PenaltyCalculationBase,
  PolicyFinancialComponents,
  RequiredPaymentDocumentRule,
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

const EDITOR_STEPS: StepperStep[] = [
  { label: 'Scheme & Payout Basis', description: 'Scheme, categories & components' },
  { label: 'Installments & Eligibility', description: 'Ordered split & thresholds' },
  { label: 'Claim Rules & Evidence', description: 'Deadlines, UC & penalties' },
  { label: 'Review & Preview', description: 'Schedule & TP milestone preview' }
];

const CATEGORY_OPTIONS = ['Rajvik', 'Samarth', 'Saksham', 'Women', 'SC/ST', 'OBC', 'General'];

const PAYOUT_BASIS_OPTIONS: DropdownOption[] = [
  { value: 'FIXED_TRANCHE', label: 'Fixed Tranche (% of Sanctioned Cost)' },
  { value: 'PER_TRAINEE_HOUR', label: 'Per Trainee Hour' },
  { value: 'OUTCOME_LINKED', label: 'Outcome Linked (Placement / Certification)' }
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

const PENALTY_BASE_OPTIONS: DropdownOption[] = [
  { value: 'GROSS_INSTALLMENT', label: 'Gross Installment Amount' },
  { value: 'ELIGIBLE_CLAIM_AMOUNT', label: 'Eligible Claim Amount' },
  { value: 'PER_DAY_DELAY', label: 'Fixed Rate Per Day of Delay' }
];

const DEFAULT_DOC_RULE: RequiredPaymentDocumentRule = {
  docTypeCode: 'TP_INVOICE',
  label: 'Signed Tax Invoice & Utilization Certificate',
  mandatory: true,
  acceptedExtensions: ['.pdf'],
  maxSizeMb: 5
};

function defaultFinancialComponents(): PolicyFinancialComponents {
  return {
    trainingCost: { enabled: true, rate: 45 },
    hostelCost: { enabled: false, rate: 0 },
    toolkitCost: { enabled: false, rate: 0 },
    incentiveCost: { enabled: false, rate: 0 }
  };
}

function createEmptyInstallment(policyVersionId: string, schemeId: string, seq: number): SchemeInstallmentRule {
  return {
    installmentRuleId: `${policyVersionId}-INST-${seq}`,
    policyVersionId,
    schemeId,
    sequence: seq,
    code: `INST_${seq}`,
    title: seq === 1 ? '1st Installment (Commencement)' : seq === 2 ? '2nd Installment (Mid-Term)' : `${seq}th Installment`,
    percentage: seq === 1 ? 30 : seq === 2 ? 70 : 0,
    eligibleTrigger: '',
    claimDeadlineDays: 30,
    thresholdPercent: 75,
    attendanceBasis: 'BIOMETRIC',
    outcomeRequirements: '',
    exemptions: '',
    dependsOnPrevious: seq > 1,
    requiredDocuments: [DEFAULT_DOC_RULE]
  };
}

@Component({
  selector: 'app-payment-policy-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    SubPageComponent,
    StepperComponent,
    FormSectionComponent,
    FormInputComponent,
    DropdownComponent,
    ButtonComponent,
    IconComponent,
    SwitchComponent,
    PaymentMilestoneCardComponent,
    StatusBadgeComponent,
    DetailFieldComponent
  ],
  template: `
    <app-sub-page
      [title]="pageTitle()"
      [subtitle]="pageSubtitle()"
      backLabel="Back to Payment Master"
      (back)="goBack()"
    >
      <div headerActions class="flex items-center gap-2 flex-wrap">
        <app-status-badge [variant]="statusVariant(draft().status)">
          {{ statusLabel(draft().status) }}
        </app-status-badge>
        @if (isReadOnly()) {
          @if (canCreate()) {
            <button appButton size="sm" type="button" (click)="createNewVersionFromCurrent()">
              <app-icon name="plus" size="sm" />
              <span>Create New Version</span>
            </button>
          }
        } @else {
          <button appButton variant="outline" size="sm" type="button" (click)="saveDraft()">
            <app-icon name="document" size="sm" />
            <span>Save Draft</span>
          </button>
          @if (currentStep() === 4) {
            <button appButton size="sm" type="button" (click)="publish()">
              <app-icon name="check" size="sm" />
              <span>Publish Policy</span>
            </button>
          }
        }
      </div>

      <div class="space-y-5 font-sans">
        @if (foundation.isPreviewMode()) {
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#EADCE2] bg-[#FCF8FA] px-4 py-2.5 text-xs text-[#625663]" role="status">
            <span>
              <strong class="font-semibold text-[#7C0E44]">Preview Mode:</strong>
              {{ isReadOnly() ? 'Published policy versions are read-only. Use Create New Version to make changes.' : 'Changes are stored in the frontend preview session until backend policy endpoints are connected.' }}
            </span>
            @if (draft().isTestData) {
              <span class="rounded border border-[#EADCE2] bg-[#F8EDF1] px-2 py-0.5 text-[10px] font-bold uppercase text-[#7C0E44]">
                TEST DATA
              </span>
            }
          </div>
        }

        <app-stepper
          variant="wizard"
          [steps]="steps"
          [currentStep]="currentStep()"
          (stepClick)="goToStep($event)"
        />

        <!-- STEP 1: Scheme & Payout Basis -->
        @if (currentStep() === 1) {
          <div class="rounded-xl border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-6">
            <app-form-section title="1. Scheme & Policy Scope">
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label class="block text-xs sm:text-[12.5px] font-medium leading-[18px] text-[#25212A] mb-1">
                    Scheme <span class="text-rose-600 font-bold">*</span>
                  </label>
                  <app-dropdown
                    class="w-full"
                    [disabled]="isReadOnly() || mode() === 'edit-draft'"
                    [options]="schemeSelectOptions()"
                    [value]="draft().schemeId"
                    (valueChange)="onSchemeChange($event)"
                  />
                </div>
                <app-form-input
                  label="Effective From"
                  type="date"
                  [required]="true"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().effectiveFrom)"
                  (valueChange)="patchDraft({ effectiveFrom: $event })"
                />
                <app-form-input
                  label="Effective To (Optional)"
                  type="date"
                  [disabled]="isReadOnly()"
                  [error]="dateRangeError()"
                  [value]="'' + (draft().effectiveTo || '')"
                  (valueChange)="patchDraft({ effectiveTo: $event || null })"
                />
                <div>
                  <label class="block text-xs sm:text-[12.5px] font-medium leading-[18px] text-[#25212A] mb-1">
                    Payout Basis <span class="text-rose-600 font-bold">*</span>
                  </label>
                  <app-dropdown
                    class="w-full"
                    [disabled]="isReadOnly()"
                    [options]="payoutBasisOptions"
                    [value]="draft().payoutBasis || 'FIXED_TRANCHE'"
                    (valueChange)="patchDraft({ payoutBasis: $any($event) })"
                  />
                </div>
              </div>

              <div class="mt-4">
                <label class="block text-xs font-semibold text-[#25212A] mb-2">Eligible Categories</label>
                <div class="flex flex-wrap gap-2">
                  @for (cat of categoryOptions; track cat) {
                    <button
                      type="button"
                      [disabled]="isReadOnly()"
                      (click)="toggleCategory(cat)"
                      class="px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer disabled:cursor-default"
                      [class.bg-[#7C0E44]]="hasCategory(cat)"
                      [class.text-white]="hasCategory(cat)"
                      [class.border-[#7C0E44]]="hasCategory(cat)"
                      [class.bg-white]="!hasCategory(cat)"
                      [class.text-[#625663]]="!hasCategory(cat)"
                      [class.border-[#EADCE2]]="!hasCategory(cat)"
                    >
                      {{ cat }}
                    </button>
                  }
                </div>
              </div>
            </app-form-section>

            <app-form-section title="Separate Financial Components">
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                @for (comp of componentKeys; track comp.key) {
                  @let rule = componentsState()[comp.key];
                  <div class="rounded-lg border border-[#EADCE2] bg-[#FCF8FA] p-3.5 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-bold text-[#25212A]">{{ comp.label }}</span>
                      <app-switch
                        [checked]="rule.enabled"
                        [disabled]="isReadOnly()"
                        [label]="rule.enabled ? 'On' : 'Off'"
                        (toggled)="toggleComponent(comp.key)"
                      />
                    </div>
                    <app-form-input
                      [label]="comp.rateLabel"
                      type="number"
                      [disabled]="isReadOnly() || !rule.enabled"
                      [value]="'' + (rule.rate)"
                      (valueChange)="setComponentRate(comp.key, $event)"
                    />
                  </div>
                }
              </div>
            </app-form-section>
          </div>
        }

        <!-- STEP 2: Installments & Eligibility -->
        @if (currentStep() === 2) {
          <div class="rounded-xl border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#EADCE2] pb-3.5">
              <div>
                <h2 class="m-0 text-[18px] font-bold text-[#7C0E44]">Installments &amp; Eligibility Rules</h2>
                <p class="m-0 mt-0.5 text-xs text-[#625663]">
                  Configure two, three, or more ordered installments. Total training split must equal 100% to publish.
                </p>
              </div>
              <div class="flex items-center gap-3">
                <span
                  class="rounded-full px-3 py-1 text-xs font-bold tabular-nums border"
                  [class.bg-emerald-50]="totalSplit() === 100"
                  [class.text-emerald-800]="totalSplit() === 100"
                  [class.border-emerald-200]="totalSplit() === 100"
                  [class.bg-rose-50]="totalSplit() !== 100"
                  [class.text-rose-700]="totalSplit() !== 100"
                  [class.border-rose-200]="totalSplit() !== 100"
                >
                  Total Split: {{ totalSplit() }}%
                </span>
                @if (!isReadOnly()) {
                  <button appButton variant="outline" size="sm" type="button" (click)="addInstallment()">
                    <app-icon name="plus" size="xs" />
                    <span>Add Installment</span>
                  </button>
                }
              </div>
            </div>

            <div class="space-y-4">
              @for (row of draft().installmentRules; track row.installmentRuleId; let idx = $index) {
                @let rowErr = rowError(row, idx);
                <div
                  class="rounded-xl border p-4 space-y-3"
                  [class.border-rose-300]="!!rowErr"
                  [class.bg-rose-50/30]="!!rowErr"
                  [class.border-[#EADCE2]]="!rowErr"
                  [class.bg-[#FCF8FA]]="!rowErr"
                >
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <span class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#7C0E44] text-xs font-bold text-white tabular-nums">
                        {{ idx + 1 }}
                      </span>
                      <span class="text-sm font-bold text-[#25212A]">{{ row.title || 'Installment ' + (idx + 1) }}</span>
                    </div>
                    <div class="flex items-center gap-3">
                      @if (rowErr) {
                        <span class="text-xs font-semibold text-rose-700" role="alert">{{ rowErr }}</span>
                      }
                      @if (!isReadOnly() && draft().installmentRules.length > 2) {
                        <button
                          appButton
                          variant="ghost"
                          size="xs"
                          type="button"
                          (click)="removeInstallment(idx)"
                          title="Remove installment"
                        >
                          <app-icon name="trash" size="xs" class="text-rose-600" />
                          <span class="text-rose-600">Remove</span>
                        </button>
                      }
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
                      (valueChange)="updateInstallment(idx, { percentage: +$event })"
                    />
                    <app-form-input
                      label="Milestone / Trigger"
                      [required]="true"
                      [disabled]="isReadOnly()"
                      [value]="'' + (row.eligibleTrigger)"
                      (valueChange)="updateInstallment(idx, { eligibleTrigger: $event })"
                    />
                    <app-form-input
                      label="Threshold (%)"
                      type="number"
                      [disabled]="isReadOnly()"
                      [value]="'' + (row.thresholdPercent ?? 75)"
                      (valueChange)="updateInstallment(idx, { thresholdPercent: +$event })"
                    />
                    <div>
                      <label class="block text-xs sm:text-[12.5px] font-medium leading-[18px] text-[#25212A] mb-1">Attendance Basis</label>
                      <app-dropdown
                        class="w-full"
                        [disabled]="isReadOnly()"
                        [options]="attendanceOptions"
                        [value]="row.attendanceBasis || 'BIOMETRIC'"
                        (valueChange)="updateInstallment(idx, { attendanceBasis: $any($event) })"
                      />
                    </div>
                    <app-form-input
                      label="Claim Deadline (Days)"
                      type="number"
                      [disabled]="isReadOnly()"
                      [value]="'' + (row.claimDeadlineDays)"
                      (valueChange)="updateInstallment(idx, { claimDeadlineDays: +$event })"
                    />
                    <app-form-input
                      label="Outcome Requirements"
                      [disabled]="isReadOnly()"
                      placeholder="e.g. 70% placement verification"
                      [value]="'' + (row.outcomeRequirements || '')"
                      (valueChange)="updateInstallment(idx, { outcomeRequirements: $event })"
                    />
                    <app-form-input
                      label="Exemptions"
                      [disabled]="isReadOnly()"
                      placeholder="Optional exemption rule"
                      [value]="'' + (row.exemptions || '')"
                      (valueChange)="updateInstallment(idx, { exemptions: $event })"
                    />
                  </div>

                  <div class="flex items-center gap-2 pt-1">
                    <app-switch
                      [checked]="row.dependsOnPrevious ?? idx > 0"
                      [disabled]="isReadOnly() || idx === 0"
                      label="Requires previous installment completion"
                      (toggled)="updateInstallment(idx, { dependsOnPrevious: !(row.dependsOnPrevious ?? idx > 0) })"
                    />
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- STEP 3: Claim Rules & Evidence -->
        @if (currentStep() === 3) {
          <div class="rounded-xl border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-6">
            <app-form-section title="3. Claim Deadlines &amp; Query Limits">
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <app-form-input
                  label="Scheme Claim Window (Days)"
                  type="number"
                  [required]="true"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().maxClaimWindowDays)"
                  (valueChange)="patchDraft({ maxClaimWindowDays: +$event })"
                />
                <app-form-input
                  label="Late Cutoff Grace (Days)"
                  type="number"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().lateCutoffDays ?? 15)"
                  (valueChange)="patchDraft({ lateCutoffDays: +$event })"
                />
                <div>
                  <label class="block text-xs sm:text-[12.5px] font-medium leading-[18px] text-[#25212A] mb-1">Missed-Claim Treatment</label>
                  <app-dropdown
                    class="w-full"
                    [disabled]="isReadOnly()"
                    [options]="missedClaimOptions"
                    [value]="draft().missedClaimTreatment || 'ALLOW_WITH_LATE_FEE'"
                    (valueChange)="patchDraft({ missedClaimTreatment: $any($event) })"
                  />
                </div>
                <app-form-input
                  label="Max Auditor Query Rounds"
                  type="number"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().maxQueryCount ?? 2)"
                  (valueChange)="patchDraft({ maxQueryCount: +$event })"
                />
                <app-form-input
                  label="Query Response Window (Days)"
                  type="number"
                  [disabled]="isReadOnly()"
                  [value]="'' + (draft().queryResponseDays ?? 10)"
                  (valueChange)="patchDraft({ queryResponseDays: +$event })"
                />
                <div>
                  <label class="block text-xs sm:text-[12.5px] font-medium leading-[18px] text-[#25212A] mb-1">Penalty Calculation Base</label>
                  <app-dropdown
                    class="w-full"
                    [disabled]="isReadOnly()"
                    [options]="penaltyBaseOptions"
                    [value]="draft().penaltyCalculationBase || 'GROSS_INSTALLMENT'"
                    (valueChange)="patchDraft({ penaltyCalculationBase: $any($event) })"
                  />
                </div>
              </div>

              <div class="mt-4 flex flex-wrap items-center gap-4">
                <app-switch
                  [checked]="draft().allowCombinedClaims"
                  [disabled]="isReadOnly()"
                  label="Permit Combined Claims (bundle multiple eligible installments into one request)"
                  (toggled)="patchDraft({ allowCombinedClaims: !draft().allowCombinedClaims })"
                />
              </div>
            </app-form-section>

            <app-form-section title="UC Template &amp; Independent Document-Link Validity">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            </app-form-section>
          </div>
        }

        <!-- STEP 4: Review & Preview -->
        @if (currentStep() === 4) {
          <div class="space-y-5">
            @if (validationIssues().length > 0) {
              <div class="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-2" role="alert">
                <h3 class="m-0 text-sm font-bold text-rose-800">Unresolved Rules Required Before Publishing</h3>
                <ul class="m-0 pl-4 space-y-1 text-xs text-rose-700">
                  @for (issue of validationIssues(); track $index) {
                    <li>
                      <button
                        type="button"
                        class="underline font-semibold cursor-pointer bg-transparent border-0 p-0 text-rose-800"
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

            <div class="rounded-xl border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-4">
              <h2 class="m-0 text-[18px] font-bold text-[#7C0E44]">Payment Schedule Summary</h2>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-lg border border-[#EADCE2] bg-[#FCF8FA] p-4">
                <app-detail-field label="Scheme" [value]="draft().schemeName" />
                <app-detail-field label="Version &amp; Status" [value]="'v' + draft().versionNumber + ' · ' + statusLabel(draft().status)" />
                <app-detail-field label="Effective From" [value]="formatDay(draft().effectiveFrom)" />
                <app-detail-field label="Combined Claims" [value]="draft().allowCombinedClaims ? 'Permitted' : 'Not Permitted'" />
                <app-detail-field label="Claim Window / Late Cutoff" [value]="draft().maxClaimWindowDays + 'd / +' + (draft().lateCutoffDays ?? 15) + 'd'" />
                <app-detail-field label="UC Link Validity (Independent)" [value]="(draft().ucLinkValidityDays ?? 30) + ' days'" />
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                @for (rule of draft().installmentRules; track rule.installmentRuleId) {
                  <div class="rounded-lg border border-[#EADCE2] p-3.5 bg-white">
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-semibold text-xs text-[#25212A]">{{ rule.sequence }}. {{ rule.title }}</span>
                      <span class="rounded-full bg-[#F8EDF1] px-2 py-0.5 text-xs font-bold text-[#7C0E44] tabular-nums">
                        {{ rule.percentage }}%
                      </span>
                    </div>
                    <p class="m-0 mt-1 text-[11px] text-[#625663]">{{ rule.eligibleTrigger || 'Missing trigger' }}</p>
                    <p class="m-0 mt-1 text-[11px] text-[#625663]">Deadline: {{ rule.claimDeadlineDays }} days</p>
                  </div>
                }
              </div>
            </div>

            <div class="rounded-xl border border-[#EADCE2] bg-white p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 class="m-0 text-[18px] font-bold text-[#7C0E44]">TP Milestone Preview</h2>
                  <p class="m-0 mt-0.5 text-xs text-[#625663]">
                    Preview how a Training Partner sees installment eligibility and payouts under a sample batch scenario.
                  </p>
                </div>
                <div class="w-full sm:w-80">
                  <label class="block text-xs sm:text-[12.5px] font-medium leading-[18px] text-[#25212A] mb-1">Batch Scenario</label>
                  <app-dropdown
                    class="w-full"
                    [options]="scenarioSelectOptions()"
                    [value]="selectedScenarioId()"
                    (valueChange)="selectedScenarioId.set($event)"
                  />
                </div>
              </div>

              @if (previewScenario(); as scenario) {
                <div class="space-y-2.5">
                  @if (scenario.milestones[0]; as first) {
                    <p class="m-0 text-xs font-semibold text-slate-700">{{ first.batchCode }}</p>
                  }
                  @for (m of scenario.milestones; track m.installmentRuleId) {
                    <app-payment-milestone-card [milestone]="m" />
                  }
                </div>
              }
            </div>
          </div>
        }

        <!-- Step Navigation Footer -->
        <div class="flex items-center justify-between gap-3 pt-2">
          <button
            appButton
            variant="outline"
            type="button"
            [disabled]="currentStep() === 1"
            (click)="goToStep(currentStep() - 1)"
          >
            <app-icon name="chevron-left" size="xs" />
            <span>Previous</span>
          </button>

          <div class="flex items-center gap-2">
            @if (currentStep() < 4) {
              <button appButton type="button" (click)="goToStep(currentStep() + 1)">
                <span>Next Step</span>
                <app-icon name="chevron-right" size="xs" />
              </button>
            }
          </div>
        </div>
      </div>
    </app-sub-page>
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
  readonly categoryOptions = CATEGORY_OPTIONS;
  readonly payoutBasisOptions = PAYOUT_BASIS_OPTIONS;
  readonly attendanceOptions = ATTENDANCE_OPTIONS;
  readonly missedClaimOptions = MISSED_CLAIM_OPTIONS;
  readonly penaltyBaseOptions = PENALTY_BASE_OPTIONS;
  readonly componentKeys: ReadonlyArray<{ key: keyof PolicyFinancialComponents; label: string; rateLabel: string }> = [
    { key: 'trainingCost', label: 'Training Cost', rateLabel: 'Base Rate / Hour (INR)' },
    { key: 'hostelCost', label: 'Hostel Cost', rateLabel: 'Per Day Cap (INR)' },
    { key: 'toolkitCost', label: 'Toolkit Cost', rateLabel: 'Per Trainee Cap (INR)' },
    { key: 'incentiveCost', label: 'Incentive Cost', rateLabel: 'Placement Bonus (INR)' }
  ];

  readonly mode = signal<'create' | 'edit-draft' | 'view-published'>('create');
  readonly currentStep = signal<number>(1);
  readonly selectedScenarioId = signal<string>('samarth-halfway');

  readonly draft = signal<SchemePaymentPolicyVersion>(this.buildBlankPolicy('SCH-SAMARTH-01'));

  readonly isReadOnly = computed(() => this.mode() === 'view-published' || this.draft().status !== 'DRAFT');
  readonly canCreate = computed(
    () =>
      this.tableAccess.isMock() ||
      !this.tableAccess.loaded() ||
      this.tableAccess.can('PaymentPolicies', 'POST') ||
      (this.foundation.isPreviewMode() && !this.tableAccess.table('PaymentPolicies'))
  );

  readonly pageTitle = computed(() => {
    if (this.mode() === 'view-published') return `View Policy · ${this.draft().schemeName}`;
    if (this.mode() === 'edit-draft') return `Edit Draft Policy · ${this.draft().schemeName}`;
    return 'Create Payment Policy';
  });

  readonly pageSubtitle = computed(
    () => `Version v${this.draft().versionNumber} · ${this.statusLabel(this.draft().status)}`
  );

  readonly componentsState = computed<PolicyFinancialComponents>(
    () => this.draft().financialComponents ?? defaultFinancialComponents()
  );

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
          return;
        }
      }
      const schemeId = this.route.snapshot.queryParamMap.get('schemeId') || 'SCH-SAMARTH-01';
      this.draft.set(this.buildBlankPolicy(schemeId));
      this.mode.set('create');
    });
  }

  private buildBlankPolicy(schemeId: string): SchemePaymentPolicyVersion {
    const ref = this.foundation.policies().find(p => p.schemeId === schemeId);
    const id = `POL-DRAFT-${Date.now().toString().slice(-5)}`;
    return {
      policyVersionId: id,
      schemeId,
      schemeCode: ref?.schemeCode || 'SCHEME',
      schemeName: ref?.schemeName || 'Selected Scheme',
      schemeCategory: ref?.schemeCategory || 'General',
      versionNumber: (ref?.versionNumber ?? 0) + 1,
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: null,
      eligibleCategories: ref?.eligibleCategories ?? [ref?.schemeCategory || 'General'],
      payoutBasis: 'FIXED_TRANCHE',
      financialComponents: defaultFinancialComponents(),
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

  onSchemeChange(schemeId: string): void {
    const ref = this.foundation.policies().find(p => p.schemeId === schemeId);
    this.patchDraft({
      schemeId,
      schemeCode: ref?.schemeCode || 'SCHEME',
      schemeName: ref?.schemeName || schemeId,
      schemeCategory: ref?.schemeCategory || 'General'
    });
  }

  hasCategory(cat: string): boolean {
    return (this.draft().eligibleCategories ?? []).includes(cat);
  }

  toggleCategory(cat: string): void {
    const current = this.draft().eligibleCategories ?? [];
    const next = current.includes(cat) ? current.filter(c => c !== cat) : [...current, cat];
    this.patchDraft({ eligibleCategories: next });
  }

  toggleComponent(key: keyof PolicyFinancialComponents): void {
    const comp = this.componentsState();
    this.patchDraft({
      financialComponents: { ...comp, [key]: { ...comp[key], enabled: !comp[key].enabled } }
    });
  }

  setComponentRate(key: keyof PolicyFinancialComponents, value: unknown): void {
    const comp = this.componentsState();
    this.patchDraft({
      financialComponents: { ...comp, [key]: { ...comp[key], rate: Math.max(0, Number(value) || 0) } }
    });
  }

  addInstallment(): void {
    const d = this.draft();
    const seq = d.installmentRules.length + 1;
    this.patchDraft({
      installmentRules: [...d.installmentRules, createEmptyInstallment(d.policyVersionId, d.schemeId, seq)]
    });
  }

  removeInstallment(index: number): void {
    const rules = this.draft().installmentRules
      .filter((_, i) => i !== index)
      .map((r, i) => ({ ...r, sequence: i + 1, code: `INST_${i + 1}` }));
    this.patchDraft({ installmentRules: rules });
  }

  updateInstallment(index: number, patch: Partial<SchemeInstallmentRule>): void {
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

  saveDraft(): void {
    const saved = this.foundation.saveDraftPolicy(this.draft());
    this.draft.set(structuredClone(saved));
    this.mode.set('edit-draft');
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
