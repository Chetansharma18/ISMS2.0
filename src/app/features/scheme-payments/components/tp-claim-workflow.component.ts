// ui-guard-allow: page-frame - uses SubPageComponent full-screen wizard layout
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DocumentViewerService } from '../../../core/services/document-viewer.service';
import {
  DropdownComponent,
  DropdownOption,
  ButtonComponent,
  FormFileUploadComponent,
  FormInputComponent,
  IconComponent,
  LoaderComponent,
  StepperComponent,
  StepperStep,
  SubPageComponent
} from '../../../shared/components';
import { FileDoc } from '../../registration/models/otr-form.model';
import {
  BatchPaymentMilestone,
  ClaimCaDetails,
  ClaimDocumentRef,
  PaymentClaimLine,
  PaymentClaimRequest,
  SchemeInstallmentRule,
  UcType
} from '../models/scheme-payment.model';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import { calculateClaimBreakdown } from '../utils/payment-breakdown.util';
import { SettlementBreakdownComponent } from './settlement-breakdown.component';

interface EvidenceChecklistRow {
  code: string;
  label: string;
  mandatory: boolean;
  installmentLabels: string[];
  fileDoc: FileDoc | null;
}

const STEPS: StepperStep[] = [
  { label: 'Select Installments', description: 'Eligible milestones & split' },
  { label: 'Evidence & UC', description: 'Checklist, UC type & CA details' },
  { label: 'Review & Submit', description: 'Breakdown & confirmation' }
];

const UC_OPTIONS: DropdownOption[] = [
  { value: 'INTERIM', label: 'Interim Utilization Certificate (UC)' },
  { value: 'FINAL', label: 'Final Utilization Certificate (UC)' }
];

@Component({
  selector: 'app-tp-claim-workflow',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    SubPageComponent,
    StepperComponent,
    ButtonComponent,
    FormInputComponent,
    DropdownComponent,
    FormFileUploadComponent,
    IconComponent,
    LoaderComponent,
    SettlementBreakdownComponent
  ],
  template: `
    <app-sub-page
      [title]="pageTitle()"
      [subtitle]="pageSubtitle()"
      backLabel="Back to Batch Payments"
      (back)="goBack()"
    >
      <div headerActions class="flex items-center gap-2 flex-wrap">
        @if (isPreviewMode()) {
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F8EDF1] text-[#7C0E44] border border-[#EADCE2]">
            Preview Mode
          </span>
        }
        @if (activeClaim()?.isTestData) {
          <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#F2DACE] text-[#520A2E]">
            TEST DATA
          </span>
        }
      </div>

      @if (!batchData().policy && !existingClaim()) {
        <div class="rounded-2xl border border-[#EADCE2] bg-white p-8 text-center">
          <p class="text-sm font-semibold text-[#520A2E]">Claim or batch payment context was not found.</p>
          <p class="text-xs text-[#625663] mt-1">Return to Batch Details to select an eligible installment.</p>
          <button
            appButton
            variant="primary"
            size="sm"
            type="button"
            class="mt-4"
            (click)="goBack()"
          >
            Back to Batch Payments
          </button>
        </div>
      } @else {
        <div class="space-y-5">
          <!-- Batch / Claim Context Strip -->
          <div class="rounded-2xl border border-[#EADCE2] bg-white p-4 flex flex-wrap items-center justify-between gap-4">
            <div class="flex flex-wrap items-center gap-5 text-xs">
              <div>
                <span class="text-[#625663] block">Batch</span>
                <span class="font-semibold text-[#25212A]">{{ batchCodeDisplay() }}</span>
              </div>
              <div>
                <span class="text-[#625663] block">Scheme</span>
                <span class="font-semibold text-[#25212A]">{{ batchData().policy?.schemeName ?? existingClaim()?.schemeName ?? 'Scheme' }}</span>
              </div>
              <div>
                <span class="text-[#625663] block">Policy Version</span>
                <span class="font-semibold text-[#7C0E44]">{{ batchData().policy ? 'v' + batchData().policy!.versionNumber : (existingClaim()?.policyVersionId ?? '-') }}</span>
              </div>
              @if (claimReference(); as ref) {
                <div>
                  <span class="text-[#625663] block">Claim Reference</span>
                  <span class="font-semibold text-[#520A2E]">{{ ref }}</span>
                </div>
              }
            </div>
            @if (statusBannerLabel(); as statusLabel) {
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F8EDF1] text-[#7C0E44] border border-[#EADCE2]">
                {{ statusLabel }}
              </span>
            }
          </div>

          <!-- Auditor Query Banner (Respond to Query Mode) -->
          @if (isQueryMode() && queryDetails(); as q) {
            <div class="rounded-2xl border border-[#D49A9A] bg-[#FCF8FA] p-4 space-y-2.5">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <app-icon name="error" size="sm" class="text-[#7C0E44]" />
                    <h2 class="text-[15px] font-bold text-[#520A2E]">Auditor Query Raised</h2>
                  </div>
                  <p class="text-sm text-[#25212A] mt-1">{{ q.question }}</p>
                  <p class="text-xs text-[#625663] mt-1">
                    @if (q.raisedBy) { Raised by {{ q.raisedBy }} &bull; }
                    Response Deadline: <span class="font-semibold text-[#7C0E44]">{{ q.responseDeadlineAt || 'As per scheme SLA' }}</span>
                  </p>
                </div>
                @if (q.affectedTarget) {
                  <button
                    appButton
                    variant="primary"
                    size="xs"
                    type="button"
                    (click)="jumpToQueryTarget()"
                    class="shrink-0"
                  >
                    Open Affected {{ q.affectedTarget.kind === 'document' ? 'Document' : 'Field' }}: {{ q.affectedTarget.label }}
                  </button>
                }
              </div>
            </div>
          }

          <!-- Confirmed Submission / View Claim Summary -->
          @if (isSubmittedConfirmation() || isViewOnly()) {
            <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F6E7EA]">
                <div>
                  <h2 class="text-[18px] font-bold text-[#520A2E]">
                    {{ isSubmittedConfirmation() ? 'Claim Submitted Successfully' : 'Claim Reference & Installment Statuses' }}
                  </h2>
                  <p class="text-xs text-[#625663] mt-0.5">
                    Claim Reference: <span class="font-semibold text-[#25212A]">{{ claimReference() }}</span>
                    @if (submittedClaim()?.submittedAt; as subAt) {
                      &bull; Submitted on {{ subAt | date:'dd/MM/yyyy, hh:mm a' }}
                    }
                  </p>
                </div>
                <span class="px-3 py-1 rounded-full text-xs font-semibold bg-[#F8EDF1] text-[#7C0E44] border border-[#EADCE2]">
                  {{ submittedClaim()?.claimStatus ?? activeClaim()?.claimStatus }}
                </span>
              </div>

              <div class="overflow-x-auto">
                <!-- ui-guard-allow: raw-table - per-installment claim breakdown summary table -->
                <table class="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr class="border-b border-[#EADCE2] text-[#625663] bg-[#FCF8FA]">
                      <th class="py-2.5 px-3 font-semibold">Installment</th>
                      <th class="py-2.5 px-3 font-semibold">Installment Status</th>
                      <th class="py-2.5 px-3 font-semibold text-right">Estimated Gross</th>
                      <th class="py-2.5 px-3 font-semibold text-right">Deductions</th>
                      <th class="py-2.5 px-3 font-semibold text-right">Net Payable</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (line of breakdown().lineBreakdown; track line.claimLineId; let i = $index) {
                      <tr class="border-b border-[#F6E7EA]">
                        <td class="py-2.5 px-3 font-semibold text-[#25212A]">{{ line.installmentTitle }}</td>
                        <td class="py-2.5 px-3">
                          <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#F8EDF1] text-[#7C0E44]">
                            {{ displayLines()[i]?.lineStatus ?? 'PENDING' }}
                          </span>
                        </td>
                        <td class="py-2.5 px-3 text-right">₹{{ line.grossAmount | number:'1.0-0' }}</td>
                        <td class="py-2.5 px-3 text-right">₹{{ line.deductionAmount | number:'1.0-0' }}</td>
                        <td class="py-2.5 px-3 text-right font-bold text-[#7C0E44]">₹{{ line.netPayableAmount | number:'1.0-0' }}</td>
                      </tr>
                    }
                  </tbody>
                  <tfoot>
                    <tr class="bg-[#FCF8FA] font-bold text-[#520A2E]">
                      <td class="py-2.5 px-3" colspan="2">Total Claim Breakdown</td>
                      <td class="py-2.5 px-3 text-right">₹{{ breakdown().grossClaimAmount | number:'1.0-0' }}</td>
                      <td class="py-2.5 px-3 text-right">₹{{ breakdown().totalDeductions | number:'1.0-0' }}</td>
                      <td class="py-2.5 px-3 text-right">₹{{ breakdown().netPayableAmount | number:'1.0-0' }}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              @if (activeClaim(); as currentClaim) {
                <app-settlement-breakdown [claim]="currentClaim" />
              }

              @if (displayDocuments().length > 0) {
                <div class="space-y-2 pt-2">
                  <h3 class="text-xs font-bold uppercase tracking-wider text-[#625663]">Submitted Evidence & UC</h3>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    @for (doc of displayDocuments(); track doc.documentId) {
                      <div class="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#EADCE2] bg-[#FCF8FA] text-xs">
                        <div class="min-w-0">
                          <p class="font-semibold text-[#25212A] truncate">{{ doc.label }}</p>
                          <p class="text-[11px] text-[#625663] truncate">{{ doc.fileName }}</p>
                        </div>
                        <button
                          appButton
                          variant="outline"
                          size="xs"
                          type="button"
                          (click)="previewDocRef(doc)"
                          class="shrink-0"
                        >
                          Preview
                        </button>
                      </div>
                    }
                  </div>
                </div>
              }

              @if (revisionsList().length > 0) {
                <div class="space-y-2 pt-2 border-t border-[#F6E7EA]">
                  <h3 class="text-xs font-bold uppercase tracking-wider text-[#625663]">Preserved Submission Revisions</h3>
                  <div class="space-y-2">
                    @for (rev of revisionsList(); track rev.revisionNo) {
                      <div class="p-3 rounded-lg border border-[#EADCE2] bg-[#FCF8FA] text-xs flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span class="font-semibold text-[#520A2E]">Revision #{{ rev.revisionNo }}</span>
                          <span class="text-[#625663] ml-2">Saved {{ rev.savedAt | date:'dd/MM/yyyy, hh:mm a' }}</span>
                          @if (rev.note) {
                            <p class="text-[#25212A] mt-0.5">{{ rev.note }}</p>
                          }
                        </div>
                        <span class="text-[11px] text-[#625663]">{{ rev.documents.length }} document(s) &bull; {{ rev.lines.length }} installment(s)</span>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          } @else {
            <!-- Editable 3-Step Wizard -->
            <app-stepper
              variant="wizard"
              [steps]="steps"
              [currentStep]="currentStep()"
              [completedSteps]="completedSteps()"
              (stepClick)="goToStep($event)"
            />

            @if (feedbackMessage(); as msg) {
              <div
                class="rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border"
                [ngClass]="feedbackTone() === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-[#F8EDF1] border-[#EADCE2] text-[#520A2E]'"
              >
                <span>{{ msg }}</span>
                <!-- ui-guard-allow: raw-button - inline dismiss link -->
                <button type="button" (click)="feedbackMessage.set('')" class="text-xs underline cursor-pointer">Dismiss</button>
              </div>
            }

            <!-- STEP 1: Select Installments -->
            @if (currentStep() === 1) {
              <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 class="text-[18px] font-bold text-[#520A2E]">1. Select Eligible Installments</h2>
                    <p class="text-xs text-[#625663] mt-0.5">
                      @if (allowCombinedClaims()) {
                        This policy permits combining multiple eligible installments into a single claim request.
                      } @else {
                        This policy requires one installment per claim request.
                      }
                    </p>
                  </div>
                  @if (eligibleMilestones().length === 1) {
                    <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F8EDF1] text-[#7C0E44]">
                      Single eligible installment preselected
                    </span>
                  }
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                  @for (m of selectableMilestones(); track m.installmentRuleId) {
                    <div
                      (click)="toggleInstallment(m)"
                      class="rounded-xl border p-4 transition-all"
                      [ngClass]="[
                        isSelected(m.installmentRuleId)
                          ? 'border-[#7C0E44] bg-[#FCF8FA] ring-1 ring-[#7C0E44]'
                          : 'border-[#EADCE2] bg-white',
                        canToggleMilestone(m) ? 'cursor-pointer hover:border-[#AA5E7A]' : 'opacity-65 cursor-not-allowed'
                      ]"
                    >
                      <div class="flex items-start justify-between gap-3">
                        <div class="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            [checked]="isSelected(m.installmentRuleId)"
                            [disabled]="!canToggleMilestone(m)"
                            (click)="$event.stopPropagation(); toggleInstallment(m)"
                            class="mt-1 accent-[#7C0E44]"
                          />
                          <div>
                            <p class="text-sm font-bold text-[#520A2E]">{{ m.installmentTitle }}</p>
                            <p class="text-xs text-[#625663]">{{ m.eligibilityReasons[0] || (m.eligibleFrom ? 'Eligible from ' + m.eligibleFrom : 'Milestone rule #' + m.sequence) }}</p>
                          </div>
                        </div>
                        <span class="text-sm font-bold text-[#7C0E44]">₹{{ (m.estimatedAmount ?? m.claimableAmount) | number:'1.0-0' }}</span>
                      </div>
                      @if (!m.eligible && m.eligibilityReasons.length > 0) {
                        <p class="text-[11px] text-[#625663] mt-2">
                          Pending: {{ m.eligibilityReasons.join('; ') }}
                        </p>
                      }
                      @if (m.deadlineAt) {
                        <p class="text-[11px] text-[#625663] mt-1">
                          Claim Deadline: {{ m.deadlineAt }}
                        </p>
                      }
                    </div>
                  }
                </div>

                @if (selectedInstallments().length > 0) {
                  <div class="pt-2">
                    <h3 class="text-xs font-bold uppercase tracking-wider text-[#625663] mb-2">
                      {{ selectedInstallments().length > 1 ? 'Combined Claim Per-Installment Breakdown' : 'Selected Installment Breakdown' }}
                    </h3>
                    <div class="overflow-x-auto">
                      <!-- ui-guard-allow: raw-table - selected installments breakdown summary table -->
                      <table class="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr class="border-b border-[#EADCE2] text-[#625663] bg-[#FCF8FA]">
                            <th class="py-2 px-3 font-semibold">Installment</th>
                            <th class="py-2 px-3 font-semibold text-right">Estimated Gross</th>
                            <th class="py-2 px-3 font-semibold text-right">Deductions</th>
                            <th class="py-2 px-3 font-semibold text-right">Net Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (row of breakdown().lineBreakdown; track row.claimLineId) {
                            <tr class="border-b border-[#F6E7EA]">
                              <td class="py-2 px-3 font-semibold text-[#25212A]">{{ row.installmentTitle }}</td>
                              <td class="py-2 px-3 text-right">₹{{ row.grossAmount | number:'1.0-0' }}</td>
                              <td class="py-2 px-3 text-right">₹{{ row.deductionAmount | number:'1.0-0' }}</td>
                              <td class="py-2 px-3 text-right font-bold text-[#7C0E44]">₹{{ row.netPayableAmount | number:'1.0-0' }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                }
              </div>
            }

            <!-- STEP 2: Evidence & UC -->
            @if (currentStep() === 2) {
              <div class="space-y-5">
                <!-- Evidence Checklist -->
                <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-4">
                  <div>
                    <h2 class="text-[18px] font-bold text-[#520A2E]">2. Policy Evidence Checklist</h2>
                    <p class="text-xs text-[#625663] mt-0.5">
                      Upload, preview, or replace required documents generated from the selected installment policy rules.
                    </p>
                  </div>

                  <div class="space-y-4">
                    @for (doc of evidenceChecklist(); track doc.code) {
                      <div
                        class="rounded-xl border p-3.5 transition-all"
                        [ngClass]="highlightedTargetKey() === doc.code
                          ? 'border-[#7C0E44] bg-[#FCF8FA] ring-2 ring-[#7C0E44]/30'
                          : 'border-[#EADCE2] bg-white'"
                      >
                        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-xs font-bold text-[#520A2E]">{{ doc.label }}</span>
                            @if (doc.mandatory) {
                              <span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F8EDF1] text-[#7C0E44]">Required</span>
                            }
                            @if (highlightedTargetKey() === doc.code) {
                              <span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#7C0E44] text-white">Query Target</span>
                            }
                          </div>
                          <span class="text-[11px] text-[#625663]">For: {{ doc.installmentLabels.join(', ') }}</span>
                        </div>

                        <app-form-file-upload
                          [label]="doc.label"
                          [fileDoc]="doc.fileDoc"
                          [required]="doc.mandatory"
                          [error]="docValidationError(doc)"
                          (fileDocChange)="onEvidenceFileChange(doc.code, $event)"
                        />
                      </div>
                    }
                  </div>
                </div>

                <!-- UC Type & CA Details -->
                <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 class="text-[18px] font-bold text-[#520A2E]">Utilization Certificate (UC) &amp; CA Details</h2>
                      <p class="text-xs text-[#625663] mt-0.5">
                        Distinguish Interim vs Final UC and provide CA / UDIN or prior release details where applicable.
                      </p>
                    </div>
                    @if (batchData().policy?.ucLinkValidityDays; as ucDays) {
                      <span class="text-[11px] font-semibold text-[#7C0E44] bg-[#F8EDF1] px-2.5 py-1 rounded-full">
                        UC Link Validity: {{ ucDays }} days
                      </span>
                    }
                  </div>

                  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <app-dropdown
                      label="UC Type"
                      [options]="ucOptions"
                      [value]="ucType()"
                      (valueChange)="onUcTypeChange($event)"
                    />

                    @if (showPriorReleaseField()) {
                      <div
                        [ngClass]="highlightedTargetKey() === 'priorReleaseInfo'
                          ? 'rounded-lg p-1.5 ring-2 ring-[#7C0E44]/30 bg-[#FCF8FA]'
                          : ''"
                      >
                        <app-form-input
                          label="Prior Release Reference & Amount"
                          placeholder="e.g. Sanction/UTR ref & prior released amount"
                          [value]="priorReleaseInfo()"
                          (valueChange)="priorReleaseInfo.set($event)"
                        />
                      </div>
                    }
                  </div>

                  <div
                    class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1"
                    [ngClass]="highlightedTargetKey() === 'caDetails'
                      ? 'rounded-xl p-2 ring-2 ring-[#7C0E44]/30 bg-[#FCF8FA]'
                      : ''"
                  >
                    <app-form-input
                      label="CA Firm Name"
                      placeholder="Enter Chartered Accountant firm name"
                      [required]="requiresCaDetails()"
                      [value]="caDetails().firmName"
                      (valueChange)="updateCaField('firmName', $event)"
                    />
                    <app-form-input
                      label="Signing CA Name"
                      placeholder="Enter CA full name"
                      [required]="requiresCaDetails()"
                      [value]="caDetails().caName"
                      (valueChange)="updateCaField('caName', $event)"
                    />
                    <app-form-input
                      label="ICAI Membership No."
                      placeholder="6-digit membership number"
                      [required]="requiresCaDetails()"
                      [value]="caDetails().membershipNo"
                      (valueChange)="updateCaField('membershipNo', $event)"
                    />
                    <app-form-input
                      label="UDIN"
                      placeholder="18-character UDIN"
                      [required]="requiresCaDetails()"
                      [value]="caDetails().udin"
                      (valueChange)="updateCaField('udin', $event)"
                    />
                  </div>

                  @if (isQueryMode()) {
                    <app-form-input
                      label="Query Response Remarks"
                      placeholder="Explain the updated evidence or clarification for the Auditor"
                      [required]="true"
                      [value]="queryResponseDraft()"
                      (valueChange)="queryResponseDraft.set($event)"
                    />
                  } @else {
                    <app-form-input
                      label="Claim Preparation Remarks (Optional)"
                      placeholder="Add optional notes for Auditor review"
                      [value]="draftNote()"
                      (valueChange)="draftNote.set($event)"
                    />
                  }
                </div>
              </div>
            }

            <!-- STEP 3: Review & Submit -->
            @if (currentStep() === 3) {
              <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-5">
                <div>
                  <h2 class="text-[18px] font-bold text-[#520A2E]">3. Review &amp; Submit Claim</h2>
                  <p class="text-xs text-[#625663] mt-0.5">
                    Verify installment amounts, UC classification, and attached evidence before submitting.
                  </p>
                </div>

                <div class="overflow-x-auto">
                  <!-- ui-guard-allow: raw-table - review step breakdown summary table -->
                  <table class="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr class="border-b border-[#EADCE2] text-[#625663] bg-[#FCF8FA]">
                        <th class="py-2.5 px-3 font-semibold">Installment</th>
                        <th class="py-2.5 px-3 font-semibold text-right">Estimated Gross</th>
                        <th class="py-2.5 px-3 font-semibold text-right">Deductions</th>
                        <th class="py-2.5 px-3 font-semibold text-right">Net Payable</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (line of breakdown().lineBreakdown; track line.claimLineId) {
                        <tr class="border-b border-[#F6E7EA]">
                          <td class="py-2.5 px-3 font-semibold text-[#25212A]">{{ line.installmentTitle }}</td>
                          <td class="py-2.5 px-3 text-right">₹{{ line.grossAmount | number:'1.0-0' }}</td>
                          <td class="py-2.5 px-3 text-right">₹{{ line.deductionAmount | number:'1.0-0' }}</td>
                          <td class="py-2.5 px-3 text-right font-bold text-[#7C0E44]">₹{{ line.netPayableAmount | number:'1.0-0' }}</td>
                        </tr>
                      }
                    </tbody>
                    <tfoot>
                      <tr class="bg-[#FCF8FA] font-bold text-[#520A2E]">
                        <td class="py-2.5 px-3">Total ({{ breakdown().lineBreakdown.length }} installment{{ breakdown().lineBreakdown.length > 1 ? 's' : '' }})</td>
                        <td class="py-2.5 px-3 text-right">₹{{ breakdown().grossClaimAmount | number:'1.0-0' }}</td>
                        <td class="py-2.5 px-3 text-right">₹{{ breakdown().totalDeductions | number:'1.0-0' }}</td>
                        <td class="py-2.5 px-3 text-right">₹{{ breakdown().netPayableAmount | number:'1.0-0' }}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div class="rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-3.5 space-y-1.5">
                    <p class="font-bold text-[#520A2E]">UC &amp; CA Summary</p>
                    <p><span class="text-[#625663]">UC Type:</span> <span class="font-semibold text-[#25212A]">{{ ucType() === 'FINAL' ? 'Final UC' : 'Interim UC' }}</span></p>
                    @if (caDetails().firmName || caDetails().udin) {
                      <p><span class="text-[#625663]">CA Firm:</span> {{ caDetails().firmName || '-' }} ({{ caDetails().caName || '-' }})</p>
                      <p><span class="text-[#625663]">Membership / UDIN:</span> {{ caDetails().membershipNo || '-' }} / {{ caDetails().udin || '-' }}</p>
                    }
                    @if (priorReleaseInfo()) {
                      <p><span class="text-[#625663]">Prior Release Info:</span> {{ priorReleaseInfo() }}</p>
                    }
                  </div>

                  <div class="rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-3.5 space-y-2">
                    <p class="font-bold text-[#520A2E]">Attached Evidence ({{ uploadedCount() }}/{{ evidenceChecklist().length }})</p>
                    @for (doc of evidenceChecklist(); track doc.code) {
                      <div class="flex items-center justify-between gap-2">
                        <span class="truncate text-[#25212A]">{{ doc.label }}</span>
                        @if (doc.fileDoc?.status === 'uploaded') {
                          <!-- ui-guard-allow: raw-button - compact inline preview link -->
                          <button
                            type="button"
                            (click)="previewFileDoc(doc.fileDoc!, doc.label)"
                            class="text-[#7C0E44] font-semibold hover:underline cursor-pointer shrink-0"
                          >
                            Preview
                          </button>
                        } @else {
                          <span class="text-rose-700 font-semibold shrink-0">{{ doc.mandatory ? 'Missing' : 'Optional' }}</span>
                        }
                      </div>
                    }
                  </div>
                </div>
              </div>
            }

            <!-- Wizard Action Footer -->
            <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div class="flex items-center gap-2">
                @if (currentStep() > 1) {
                  <button
                    appButton
                    variant="outline"
                    size="sm"
                    type="button"
                    (click)="prevStep()"
                    [disabled]="isSubmitting()"
                  >
                    Previous
                  </button>
                }
                <button
                  appButton
                  variant="outline"
                  size="sm"
                  type="button"
                  (click)="saveDraft()"
                  [disabled]="isSubmitting()"
                >
                  Save Draft
                </button>
              </div>

              <div class="flex items-center gap-2">
                @if (currentStep() < 3) {
                  <button
                    appButton
                    variant="primary"
                    size="sm"
                    type="button"
                    (click)="nextStep()"
                  >
                    Continue
                  </button>
                } @else {
                  <button
                    appButton
                    variant="primary"
                    size="sm"
                    type="button"
                    (click)="submitClaim()"
                    [disabled]="isSubmitting()"
                  >
                    @if (isSubmitting()) {
                      <app-loader variant="minimal-orbit" scope="inline" />
                    }
                    <span>{{ isQueryMode() ? 'Resubmit Query Response' : 'Submit Claim' }}</span>
                  </button>
                }
              </div>
            </div>
          }
        </div>
      }
    </app-sub-page>
  `
})
export class TpClaimWorkflowComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly foundation = inject(SchemePaymentFoundationService);
  private readonly docViewer = inject(DocumentViewerService);

  readonly steps = STEPS;
  readonly ucOptions = UC_OPTIONS;

  readonly batchId = signal<string>('');
  readonly claimIdParam = signal<string | null>(null);
  readonly currentStep = signal<number>(1);
  readonly selectedRuleIds = signal<readonly string[]>([]);
  readonly evidenceFiles = signal<Record<string, FileDoc | null>>({});
  readonly ucType = signal<UcType>('INTERIM');
  readonly caDetails = signal<ClaimCaDetails>({ firmName: '', caName: '', membershipNo: '', udin: '' });
  readonly priorReleaseInfo = signal<string>('');
  readonly draftNote = signal<string>('');
  readonly queryResponseDraft = signal<string>('');
  readonly highlightedTargetKey = signal<string | null>(null);
  readonly showValidationErrors = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly feedbackMessage = signal<string>('');
  readonly feedbackTone = signal<'info' | 'error'>('info');
  readonly submittedClaim = signal<PaymentClaimRequest | null>(null);

  readonly isPreviewMode = this.foundation.isPreviewMode;
  readonly batchData = computed(() => this.foundation.getBatchPayments(this.batchId()));
  readonly existingClaim = computed(() => {
    const id = this.claimIdParam();
    return id ? this.foundation.getClaimById(id) : undefined;
  });
  readonly activeClaim = computed(() => this.submittedClaim() ?? this.existingClaim() ?? null);
  readonly isQueryMode = computed(() => this.activeClaim()?.claimStatus === 'QUERY_RAISED');
  readonly isViewOnly = computed(() => {
    const claim = this.activeClaim();
    if (!claim) return false;
    return claim.claimStatus !== 'DRAFT' && claim.claimStatus !== 'QUERY_RAISED';
  });
  readonly isSubmittedConfirmation = computed(() => this.submittedClaim() !== null);

  readonly allowCombinedClaims = computed(() => this.batchData().policy?.allowCombinedClaims ?? false);
  readonly selectableMilestones = computed(() => this.batchData().milestones);
  readonly eligibleMilestones = computed(() =>
    this.selectableMilestones().filter(m => m.eligible || m.milestoneStatus === 'ELIGIBLE')
  );
  readonly selectedInstallments = computed(() => {
    const selected = new Set(this.selectedRuleIds());
    return this.selectableMilestones().filter(m => selected.has(m.installmentRuleId));
  });

  readonly batchCodeDisplay = computed(() =>
    this.batchData().milestones[0]?.batchCode ?? this.existingClaim()?.batchCode ?? this.batchId()
  );

  readonly displayLines = computed<readonly PaymentClaimLine[]>(() => {
    const existing = this.activeClaim();
    if (this.isViewOnly() && existing) {
      return existing.lines;
    }
    const policy = this.batchData().policy;
    const claimId = existing?.claimId ?? `claim-${this.batchId()}`;
    return this.selectedInstallments().map((m, idx) => {
      const priorLine = existing?.lines.find(l => l.installmentRuleId === m.installmentRuleId);
      const rule = policy?.installmentRules.find((r: SchemeInstallmentRule) => r.installmentRuleId === m.installmentRuleId);
      const gross: number = priorLine?.grossAmount ?? m.estimatedAmount ?? m.claimableAmount ?? m.grossAmount ?? 0;
      const deduction = priorLine?.deductionAmount ?? 0;
      return {
        claimLineId: priorLine?.claimLineId ?? `line-${m.installmentRuleId}-${idx + 1}`,
        claimId,
        installmentRuleId: m.installmentRuleId,
        installmentCode: priorLine?.installmentCode ?? rule?.code ?? `INST_${m.sequence}`,
        installmentTitle: m.installmentTitle,
        sequence: m.sequence,
        percentage: priorLine?.percentage ?? m.percentage,
        grossAmount: gross,
        deductionAmount: deduction,
        netPayableAmount: Math.max(0, gross - deduction),
        lineStatus: priorLine?.lineStatus ?? 'PENDING'
      };
    });
  });

  readonly breakdown = computed(() => {
    const deductions = this.activeClaim()?.deductions ?? [];
    return calculateClaimBreakdown(this.displayLines(), deductions);
  });

  readonly evidenceChecklist = computed<readonly EvidenceChecklistRow[]>(() => {
    const policy = this.batchData().policy;
    const files = this.evidenceFiles();
    const map = new Map<string, EvidenceChecklistRow>();
    const selected = this.selectedInstallments();

    if (policy) {
      for (const m of selected) {
        const rule = policy.installmentRules.find((r: SchemeInstallmentRule) => r.installmentRuleId === m.installmentRuleId);
        const docs = rule?.requiredDocuments ?? m.requiredDocuments ?? [];
        for (const doc of docs) {
          const existing = map.get(doc.docTypeCode);
          if (existing) {
            if (!existing.installmentLabels.includes(m.installmentTitle)) {
              existing.installmentLabels.push(m.installmentTitle);
            }
            existing.mandatory = existing.mandatory || doc.mandatory;
          } else {
            map.set(doc.docTypeCode, {
              code: doc.docTypeCode,
              label: doc.label,
              mandatory: doc.mandatory,
              installmentLabels: [m.installmentTitle],
              fileDoc: files[doc.docTypeCode] ?? null
            });
          }
        }
      }
    }

    // Include any pre-existing claim documents not already in policy checklist
    for (const ref of this.activeClaim()?.documents ?? []) {
      const key = ref.docTypeCode || ref.documentId;
      if (!map.has(key)) {
        map.set(key, {
          code: key,
          label: ref.label,
          mandatory: true,
          installmentLabels: ['Claim'],
          fileDoc: files[key] ?? this.toFileDoc(ref)
        });
      }
    }

    return Array.from(map.values());
  });

  readonly uploadedCount = computed(() =>
    this.evidenceChecklist().filter(d => d.fileDoc?.status === 'uploaded').length
  );

  readonly requiresCaDetails = computed(() =>
    this.ucType() === 'FINAL' || this.selectedInstallments().length > 1
  );

  readonly showPriorReleaseField = computed(() =>
    this.ucType() === 'INTERIM' ||
    this.selectedInstallments().some(m => m.sequence > 1) ||
    Boolean(this.priorReleaseInfo())
  );

  readonly completedSteps = computed<number[]>(() => {
    const done: number[] = [];
    if (this.selectedInstallments().length > 0 && this.currentStep() > 1) done.push(1);
    if (this.currentStep() > 2) done.push(2);
    return done;
  });

  readonly claimReference = computed(() => this.activeClaim()?.claimNumber ?? null);
  readonly queryDetails = computed(() => this.activeClaim()?.auditorQuery ?? null);
  readonly revisionsList = computed(() => this.activeClaim()?.revisions ?? []);
  readonly displayDocuments = computed(() => this.activeClaim()?.documents ?? []);

  readonly pageTitle = computed(() => {
    if (this.isQueryMode()) return 'Respond to Auditor Query';
    if (this.isViewOnly()) return 'View Claim Details';
    if (this.existingClaim()) return 'Continue Claim Draft';
    return 'Prepare Payment Claim';
  });

  readonly pageSubtitle = computed(() => {
    const code = this.batchCodeDisplay();
    return `Select eligible installments, attach policy evidence & UC, and submit for ${code}`;
  });

  readonly statusBannerLabel = computed(() => {
    const c = this.activeClaim();
    if (!c) return 'New Claim Draft';
    return c.claimStatus.replace(/_/g, ' ');
  });

  constructor() {
    const snap = this.route.snapshot;
    const bId = snap.paramMap.get('batchId') ?? '';
    const cId = snap.paramMap.get('claimId');
    const installmentId = snap.queryParamMap.get('installmentId');
    const combined = snap.queryParamMap.get('combined') === 'true';

    this.batchId.set(bId);
    this.claimIdParam.set(cId);

    const claim = cId ? this.foundation.getClaimById(cId) : undefined;
    if (claim) {
      this.selectedRuleIds.set(claim.lines.map(l => l.installmentRuleId));
      this.ucType.set(claim.ucType ?? 'INTERIM');
      this.caDetails.set(claim.caDetails ?? { firmName: '', caName: '', membershipNo: '', udin: '' });
      this.priorReleaseInfo.set(claim.priorReleaseInfo ?? '');
      this.draftNote.set(claim.draftNote ?? '');
      this.queryResponseDraft.set(claim.queryResponseDraft ?? '');
      const fileMap: Record<string, FileDoc | null> = {};
      for (const doc of claim.documents) {
        fileMap[doc.docTypeCode || doc.documentId] = this.toFileDoc(doc);
      }
      this.evidenceFiles.set(fileMap);
      if (claim.claimStatus === 'QUERY_RAISED') {
        this.currentStep.set(2);
      }
      return;
    }

    const eligible = this.eligibleMilestones();
    if (combined && this.allowCombinedClaims() && eligible.length > 0) {
      this.selectedRuleIds.set(eligible.map(m => m.installmentRuleId));
    } else if (installmentId && this.selectableMilestones().some(m => m.installmentRuleId === installmentId)) {
      this.selectedRuleIds.set([installmentId]);
    } else if (eligible.length === 1) {
      // Preselect the installment when only one is available.
      this.selectedRuleIds.set([eligible[0].installmentRuleId]);
    }
  }

  canToggleMilestone(m: BatchPaymentMilestone): boolean {
    return m.eligible ||
      m.milestoneStatus === 'ELIGIBLE' ||
      this.isSelected(m.installmentRuleId);
  }

  isSelected(ruleId: string): boolean {
    return this.selectedRuleIds().includes(ruleId);
  }

  toggleInstallment(m: BatchPaymentMilestone): void {
    if (!this.canToggleMilestone(m)) return;
    const current = this.selectedRuleIds();
    const exists = current.includes(m.installmentRuleId);
    if (!this.allowCombinedClaims()) {
      this.selectedRuleIds.set(exists ? [] : [m.installmentRuleId]);
    } else {
      this.selectedRuleIds.set(
        exists ? current.filter(id => id !== m.installmentRuleId) : [...current, m.installmentRuleId]
      );
    }
    const hasFinal = this.selectedInstallments().some(item => item.sequence >= (this.batchData().milestones.length || 2));
    if (hasFinal && !this.existingClaim()?.ucType) {
      this.ucType.set('FINAL');
    }
  }

  onEvidenceFileChange(code: string, doc: FileDoc | null): void {
    this.evidenceFiles.update(prev => ({ ...prev, [code]: doc }));
  }

  onUcTypeChange(value: unknown): void {
    if (value === 'INTERIM' || value === 'FINAL') {
      this.ucType.set(value);
    }
  }

  updateCaField(field: keyof ClaimCaDetails, value: string): void {
    this.caDetails.update(prev => ({ ...prev, [field]: value }));
  }

  docValidationError(doc: EvidenceChecklistRow): string {
    if (!this.showValidationErrors() || !doc.mandatory) return '';
    return doc.fileDoc?.status === 'uploaded' ? '' : `${doc.label} is required before submission.`;
  }

  jumpToQueryTarget(): void {
    const target = this.queryDetails()?.affectedTarget;
    if (!target) return;
    this.currentStep.set(2);
    this.highlightedTargetKey.set(target.key);
  }

  goToStep(step: number): void {
    if (step < 1 || step > 3) return;
    if (step > 1 && this.selectedInstallments().length === 0) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set('Select at least one eligible installment to continue.');
      return;
    }
    this.feedbackMessage.set('');
    this.currentStep.set(step);
  }

  prevStep(): void {
    this.goToStep(this.currentStep() - 1);
  }

  nextStep(): void {
    if (this.currentStep() === 1 && this.selectedInstallments().length === 0) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set('Select at least one eligible installment to continue.');
      return;
    }
    if (this.currentStep() === 2) {
      this.showValidationErrors.set(true);
      const missingDocs = this.evidenceChecklist().filter(d => d.mandatory && d.fileDoc?.status !== 'uploaded');
      if (missingDocs.length > 0) {
        this.feedbackTone.set('error');
        this.feedbackMessage.set(`Please upload all required evidence (${missingDocs.map(d => d.label).join(', ')}).`);
        return;
      }
      if (this.isQueryMode() && !this.queryResponseDraft().trim()) {
        this.feedbackTone.set('error');
        this.feedbackMessage.set('Please enter your query response remarks for the Auditor.');
        return;
      }
    }
    this.feedbackMessage.set('');
    this.currentStep.set(Math.min(3, this.currentStep() + 1));
  }

  saveDraft(): boolean {
    const payload = this.buildClaimPayload('DRAFT');
    const ok = this.foundation.saveClaimWorkflowDraft(payload);
    this.feedbackTone.set(ok ? 'info' : 'error');
    this.feedbackMessage.set(
      ok
        ? 'Claim draft and attached evidence saved.'
        : 'Unable to save draft locally.'
    );
    return ok;
  }

  submitClaim(simulateFailure = false): void {
    if (this.isSubmitting()) return;
    if (this.selectedInstallments().length === 0) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set('Select at least one eligible installment before submitting.');
      return;
    }

    this.isSubmitting.set(true);
    this.feedbackMessage.set('');
    const payload = this.buildClaimPayload(this.isQueryMode() ? 'QUERY_RAISED' : 'DRAFT');
    const result = this.foundation.submitClaimWorkflow(payload, { simulateFailure });
    this.isSubmitting.set(false);

    if (!result.ok) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(result.error);
      return;
    }

    this.submittedClaim.set(result.claim);
    this.feedbackTone.set('info');
    this.feedbackMessage.set(`Claim ${result.claim.claimNumber} submitted successfully.`);
  }

  previewFileDoc(doc: FileDoc, title: string): void {
    this.docViewer.openDocument(doc, title);
  }

  previewDocRef(ref: ClaimDocumentRef): void {
    this.docViewer.openDocument(this.toFileDoc(ref), ref.label);
  }

  goBack(): void {
    const id = this.batchId();
    if (id) {
      this.router.navigate(['/batches', id], { queryParams: { tab: 'payments' } });
    } else {
      this.router.navigate(['/batches']);
    }
  }

  private buildClaimPayload(status: PaymentClaimRequest['claimStatus']): PaymentClaimRequest {
    const existing = this.activeClaim();
    const policy = this.batchData().policy;
    const lines = this.displayLines();
    const now = new Date().toISOString();
    const ucExpiry = new Date(Date.now() + (policy?.ucLinkValidityDays ?? 30) * 86400000).toISOString();
    const documents: ClaimDocumentRef[] = this.evidenceChecklist()
      .filter(d => d.fileDoc?.status === 'uploaded')
      .map((d, idx) => ({
        documentId: `doc-${d.code}-${idx + 1}`,
        docTypeCode: d.code,
        label: d.label,
        fileName: d.fileDoc!.fileName,
        url: d.fileDoc!.fileUrl || '',
        uploadedAt: now,
        linkExpiresAt: ucExpiry,
        isLinkExpired: false
      }));

    const batchCode = this.batchCodeDisplay();
    const claimId = existing?.claimId ?? `claim-${this.batchId()}-${Date.now()}`;
    const claimNumber = existing?.claimNumber ?? `CLM/${batchCode}/${String(Date.now()).slice(-4)}`;

    return {
      claimId,
      claimNumber,
      schemeId: existing?.schemeId ?? policy?.schemeId ?? 'scheme-preview',
      schemeName: existing?.schemeName ?? policy?.schemeName ?? 'Scheme',
      schemeCategory: existing?.schemeCategory ?? policy?.schemeCategory ?? '',
      policyVersionId: existing?.policyVersionId ?? policy?.policyVersionId ?? '',
      batchId: this.batchId(),
      batchCode,
      tpId: existing?.tpId ?? 'tp-current',
      tpName: existing?.tpName ?? 'Training Partner',
      isCombinedClaim: lines.length > 1,
      lines,
      deductions: existing?.deductions ?? [],
      breakdown: calculateClaimBreakdown(lines, existing?.deductions ?? []),
      documents,
      claimStatus: status,
      settlement: existing?.settlement ?? {
        settlementId: `stl-${claimId}`,
        claimId,
        settlementStatus: 'NOT_STARTED'
      },
      availableActions: status === 'DRAFT' ? ['SUBMIT', 'VIEW_DOCUMENTS'] : ['VIEW_DOCUMENTS'],
      eligibilityReasons: existing?.eligibilityReasons ?? [],
      deadlineAt: existing?.deadlineAt ?? this.selectedInstallments()[0]?.deadlineAt ?? null,
      submittedAt: existing?.submittedAt ?? null,
      auditorRemarks: existing?.auditorRemarks ?? null,
      draftNote: this.draftNote(),
      queryResponseDraft: this.queryResponseDraft(),
      ucType: this.ucType(),
      caDetails: this.caDetails(),
      priorReleaseInfo: this.priorReleaseInfo(),
      auditorQuery: existing?.auditorQuery ?? null,
      revisions: existing?.revisions ?? [],
      isPreview: existing?.isPreview ?? true,
      isTestData: existing?.isTestData ?? policy?.isTestData ?? false
    };
  }

  private toFileDoc(ref: ClaimDocumentRef): FileDoc {
    return {
      fileName: ref.fileName,
      fileSize: 'Uploaded',
      uploadDate: ref.uploadedAt,
      fileUrl: ref.url,
      status: 'uploaded'
    };
  }
}
