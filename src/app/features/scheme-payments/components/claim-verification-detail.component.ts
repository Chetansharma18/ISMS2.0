// ui-guard-allow: page-frame - uses SubPageComponent full-screen workflow layout
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DocumentViewerService } from '../../../core/services/document-viewer.service';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownOption,
  FormFileUploadComponent,
  FormInputComponent,
  IconComponent,
  ModalComponent,
  StatusBadgeComponent,
  SubPageComponent,
  formatInr
} from '../../../shared';
import { FileDoc } from '../../registration/models/otr-form.model';
import {
  ClaimDocumentRef,
  DeductionCategory,
  PenaltyCalculationBase
} from '../models/scheme-payment.model';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import { selectInstallmentNeedingAttention, summarizeClaimLines } from '../utils/claim-verification.util';

const CATEGORY_OPTIONS: DropdownOption[] = [
  { value: 'PENALTY', label: 'Penalty' },
  { value: 'TDS', label: 'TDS' },
  { value: 'RECOVERY', label: 'Recovery' },
  { value: 'ADJUSTMENT', label: 'Adjustment' }
];

const MODE_OPTIONS: DropdownOption[] = [
  { value: 'FIXED', label: 'Fixed Amount (₹)' },
  { value: 'PERCENTAGE', label: 'Percentage (%)' }
];

const BASE_OPTIONS: DropdownOption[] = [
  { value: 'GROSS_INSTALLMENT', label: 'Gross Installment Amount' },
  { value: 'ELIGIBLE_CLAIM_AMOUNT', label: 'Eligible Claim Amount (after prior deductions)' },
  { value: 'PER_DAY_DELAY', label: 'Per-Day Delay Base' }
];

@Component({
  selector: 'app-claim-verification-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    SubPageComponent,
    StatusBadgeComponent,
    ButtonComponent,
    IconComponent,
    ModalComponent,
    DropdownComponent,
    FormInputComponent,
    FormFileUploadComponent
  ],
  template: `
    <app-sub-page
      [title]="claim() ? 'Claim Verification · ' + claim()!.claimNumber : 'Claim Verification'"
      [subtitle]="claim() ? claim()!.schemeName + ' · Batch ' + claim()!.batchCode : 'Claim workspace'"
      backLabel="Back to Claim Verification"
      (back)="goBack()"
    >
      @if (!claim(); as missing) {
        <div class="rounded-2xl border border-[#EADCE2] bg-white p-8 text-center">
          <p class="text-sm font-semibold text-[#520A2E]">Claim record not found.</p>
          <button
            appButton
            variant="primary"
            size="sm"
            type="button"
            class="mt-4"
            (click)="goBack()"
          >
            Back to Claim Verification
          </button>
        </div>
      } @else {
        <div class="space-y-5">
          <!-- Top Claim Context & Installment Selector -->
          <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-4">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs flex-1">
                <div>
                  <span class="text-[#625663] block">Claim Reference</span>
                  <span class="font-bold text-[#7C0E44]">{{ claim()!.claimNumber }}</span>
                </div>
                <div>
                  <span class="text-[#625663] block">Training Partner</span>
                  <span class="font-semibold text-[#25212A]">{{ claim()!.tpName }}</span>
                </div>
                <div>
                  <span class="text-[#625663] block">Batch</span>
                  <span class="font-semibold text-[#25212A]">{{ claim()!.batchCode }}</span>
                </div>
                <div>
                  <span class="text-[#625663] block">Scheme</span>
                  <span class="font-semibold text-[#25212A]">{{ claim()!.schemeName }}</span>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <app-status-badge variant="info">{{ claim()!.claimStatus }}</app-status-badge>
                @if (lineSummary().summaryText) {
                  <span class="text-[11px] font-medium text-[#625663]">{{ lineSummary().summaryText }}</span>
                }
              </div>
            </div>

            <!-- Installment Selector -->
            <div class="pt-3 border-t border-[#F6E7EA]">
              <span class="text-[11px] font-bold uppercase tracking-wider text-[#625663] block mb-2">
                Select Installment Line ({{ claim()!.lines.length }})
              </span>
              <div class="flex flex-wrap gap-2">
                @for (line of claim()!.lines; track line.claimLineId) {
                  <!-- ui-guard-allow: raw-button - custom installment selector card -->
                  <button
                    type="button"
                    (click)="selectLine(line.claimLineId)"
                    class="px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer"
                    [ngClass]="selectedLineId() === line.claimLineId
                      ? 'border-[#7C0E44] bg-[#FCF8FA] ring-1 ring-[#7C0E44] text-[#520A2E]'
                      : 'border-[#EADCE2] bg-white text-[#25212A] hover:bg-[#FCF8FA]'"
                  >
                    <div class="flex items-center gap-2">
                      <span class="font-bold">{{ line.installmentTitle }}</span>
                      <span class="px-1.5 py-0.5 rounded bg-[#F8EDF1] text-[10px] font-semibold text-[#7C0E44]">
                        {{ line.lineStatus }}
                      </span>
                    </div>
                    <span class="text-[11px] text-[#625663] block mt-0.5">
                      Net: {{ formatAmount(line.netPayableAmount) }}
                    </span>
                  </button>
                }
              </div>
            </div>
          </div>

          @if (feedbackMessage(); as msg) {
            <div
              class="rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border"
              [ngClass]="feedbackTone() === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-[#F8EDF1] border-[#EADCE2] text-[#520A2E]'"
            >
              <span>{{ msg }}</span>
              <!-- ui-guard-allow: raw-button - inline dismiss link -->
              <button type="button" (click)="feedbackMessage.set('')" class="underline cursor-pointer">Dismiss</button>
            </div>
          }

          <!-- Workspace Grid: Mobile stacks Checklist -> Evidence -> Amount Breakdown -> Actions -->
          <div class="flex flex-col lg:grid lg:grid-cols-12 gap-5 items-start">
            <!-- 1. CHECKLIST: Submitted Eligibility Snapshot & Prior Queries -->
            <div class="order-1 w-full lg:col-span-7 space-y-5">
              <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-4">
                <div class="flex items-center justify-between gap-2">
                  <h2 class="text-[18px] font-bold text-[#520A2E]">1. Submitted Eligibility Snapshot</h2>
                  @if (selectedRule(); as rule) {
                    <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F8EDF1] text-[#7C0E44]">
                      {{ rule.percentage }}% Share
                    </span>
                  }
                </div>

                @if (selectedRule(); as rule) {
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-3.5">
                    <div>
                      <span class="text-[#625663] block">Trigger Milestone</span>
                      <span class="font-semibold text-[#25212A]">{{ rule.eligibleTrigger }}</span>
                    </div>
                    <div>
                      <span class="text-[#625663] block">Attendance / Threshold</span>
                      <span class="font-semibold text-[#25212A]">
                        {{ rule.attendanceBasis ?? 'BIOMETRIC' }} &bull; {{ rule.thresholdPercent ?? 0 }}%
                      </span>
                    </div>
                    <div>
                      <span class="text-[#625663] block">Review Order Dependency</span>
                      <span class="font-semibold text-[#25212A]">
                        {{ rule.dependsOnPrevious ? 'Requires prior installment approval' : 'Independent' }}
                      </span>
                    </div>
                    <div>
                      <span class="text-[#625663] block">Query / Resubmission Limit</span>
                      <span class="font-semibold text-[#25212A]">
                        {{ usedQueries() }} of {{ maxQueryCount() }} used
                      </span>
                    </div>
                  </div>
                }

                @if (claim()!.eligibilityReasons.length > 0) {
                  <div class="space-y-1.5">
                    <p class="text-xs font-bold text-[#625663] uppercase tracking-wider">Eligibility Reasons</p>
                    <ul class="m-0 pl-4 space-y-1 text-xs text-[#25212A]">
                      @for (reason of claim()!.eligibilityReasons; track reason) {
                        <li>{{ reason }}</li>
                      }
                    </ul>
                  </div>
                }

                <!-- Prior Queries & Revisions -->
                <div class="pt-3 border-t border-[#F6E7EA] space-y-2">
                  <h3 class="text-xs font-bold uppercase tracking-wider text-[#625663]">Prior Queries &amp; Revisions</h3>
                  @if (claim()!.auditorQuery; as q) {
                    <div class="rounded-xl border border-[#D49A9A] bg-[#FCF8FA] p-3 text-xs space-y-1">
                      <p class="font-semibold text-[#520A2E]">Active Query: {{ q.question }}</p>
                      <p class="text-[#625663]">
                        Target: {{ q.affectedTarget?.label ?? 'Claim' }} &bull; Deadline: {{ q.responseDeadlineAt || 'N/A' }}
                      </p>
                      @if (claim()!.queryResponseDraft) {
                        <p class="text-[#25212A]">TP Response: {{ claim()!.queryResponseDraft }}</p>
                      }
                    </div>
                  }
                  @if ((claim()!.revisions?.length ?? 0) > 0) {
                    @for (rev of claim()!.revisions!; track rev.revisionNo) {
                      <div class="rounded-lg border border-[#EADCE2] bg-[#FCF8FA] p-2.5 text-xs flex justify-between gap-2">
                        <span>Revision #{{ rev.revisionNo }} ({{ rev.savedAt | date:'dd/MM/yyyy, hh:mm a' }})</span>
                        <span class="text-[#625663]">{{ rev.documents.length }} doc(s)</span>
                      </div>
                    }
                  } @else if (!claim()!.auditorQuery) {
                    <p class="text-xs text-[#625663]">No prior queries raised on this submission.</p>
                  }
                </div>
              </div>
            </div>

            <!-- 2. EVIDENCE: UC & Document Viewer -->
            <div class="order-2 w-full lg:col-span-7">
              <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-[18px] font-bold text-[#520A2E]">2. UC &amp; Evidence Viewer</h2>
                  @if (claim()!.ucType; as uc) {
                    <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F8EDF1] text-[#7C0E44]">
                      {{ uc === 'FINAL' ? 'Final UC' : 'Interim UC' }}
                    </span>
                  }
                </div>

                @if (claim()!.caDetails; as ca) {
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-3.5">
                    <div><span class="text-[#625663]">CA Firm:</span> <span class="font-semibold">{{ ca.firmName || '-' }}</span></div>
                    <div><span class="text-[#625663]">Signing CA:</span> <span class="font-semibold">{{ ca.caName || '-' }}</span></div>
                    <div><span class="text-[#625663]">Membership No:</span> <span class="font-semibold">{{ ca.membershipNo || '-' }}</span></div>
                    <div><span class="text-[#625663]">UDIN:</span> <span class="font-semibold">{{ ca.udin || '-' }}</span></div>
                  </div>
                }

                @if (claim()!.documents.length === 0) {
                  <p class="text-xs text-[#625663]">No documents attached to this claim request.</p>
                } @else {
                  <div class="space-y-2.5">
                    @for (doc of claim()!.documents; track doc.documentId) {
                      <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-3 text-xs">
                        <div class="min-w-0">
                          <p class="font-semibold text-[#25212A] truncate">{{ doc.label }}</p>
                          <p class="text-[11px] text-[#625663] truncate">
                            {{ doc.fileName }} &bull;
                            <span [class.text-rose-700]="doc.isLinkExpired">
                              {{ doc.isLinkExpired ? 'Link Expired' : 'Link valid until ' + (doc.linkExpiresAt | date:'dd/MM/yyyy') }}
                            </span>
                          </p>
                        </div>
                        <button
                          appButton
                          variant="outline"
                          size="xs"
                          type="button"
                          (click)="previewDoc(doc)"
                          class="shrink-0"
                        >
                          View Document
                        </button>
                      </div>
                    }
                  </div>
                }
              </div>
            </div>

            <!-- 3. AMOUNT BREAKDOWN -->
            <div class="order-3 w-full lg:col-span-5 lg:col-start-8 lg:row-start-1">
              <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-4">
                <h2 class="text-[18px] font-bold text-[#520A2E]">3. Payment Breakdown</h2>

                @if (selectedLine(); as line) {
                  @if (zeroAssessmentReason(); as zeroMsg) {
                    <div
                      class="rounded-xl border px-3.5 py-2.5 text-xs font-medium"
                      [ngClass]="line.grossAmount === 0
                        ? 'border-[#EADCE2] bg-[#FCF8FA] text-[#520A2E]'
                        : 'border-amber-200 bg-amber-50 text-amber-900'"
                    >
                      {{ zeroMsg }}
                    </div>
                  }

                  <div class="space-y-2 text-xs rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-4">
                    <div class="flex justify-between">
                      <span class="text-[#625663]">Selected Installment Gross</span>
                      <span class="font-semibold text-[#25212A]">{{ formatAmount(line.grossAmount) }}</span>
                    </div>
                    <div class="flex justify-between">
                      <span class="text-[#625663]">Installment Deductions</span>
                      <span class="font-semibold text-rose-700">-{{ formatAmount(line.deductionAmount) }}</span>
                    </div>
                    <div class="flex justify-between pt-2 border-t border-[#EADCE2] text-sm font-bold text-[#7C0E44]">
                      <span>Installment Net Payable</span>
                      <span>{{ formatAmount(line.netPayableAmount) }}</span>
                    </div>
                  </div>
                }

                <div class="space-y-1.5 text-xs pt-2 border-t border-[#F6E7EA]">
                  <p class="font-bold text-[#625663] uppercase tracking-wider">Overall Claim Totals</p>
                  <div class="flex justify-between"><span>Gross Claim</span><span>{{ formatAmount(claim()!.breakdown.grossClaimAmount) }}</span></div>
                  <div class="flex justify-between"><span>Penalty</span><span>{{ formatAmount(claim()!.breakdown.penaltyAmount) }}</span></div>
                  <div class="flex justify-between"><span>TDS / Recovery / Adj.</span><span>{{ formatAmount(claim()!.breakdown.tdsAmount + claim()!.breakdown.recoveryAmount + claim()!.breakdown.adjustmentAmount) }}</span></div>
                  <div class="flex justify-between font-bold text-[#520A2E] pt-1 border-t border-[#F6E7EA]">
                    <span>Total Net Payable</span>
                    <span>{{ formatAmount(claim()!.breakdown.netPayableAmount) }}</span>
                  </div>
                </div>

                @if (selectedLineDeductions().length > 0) {
                  <div class="space-y-1.5 pt-2 border-t border-[#F6E7EA]">
                    <p class="text-[11px] font-bold uppercase tracking-wider text-[#625663]">Applied Deductions (Selected Line)</p>
                    @for (ded of selectedLineDeductions(); track ded.deductionId) {
                      <div class="rounded-lg border border-[#EADCE2] bg-[#FCF8FA] p-2.5 text-xs flex justify-between gap-2">
                        <div>
                          <span class="font-semibold text-[#520A2E]">{{ ded.category }}</span>
                          <p class="text-[11px] text-[#625663]">{{ ded.reason }}</p>
                          @if (ded.supportingProofName) {
                            <p class="text-[10px] text-[#7C0E44]">Proof: {{ ded.supportingProofName }}</p>
                          }
                        </div>
                        <span class="font-bold text-rose-700 shrink-0">-{{ formatAmount(ded.amount) }}</span>
                      </div>
                    }
                  </div>
                }
              </div>
            </div>

            <!-- 4. AUDITOR ACTIONS -->
            <div class="order-4 w-full lg:col-span-5 lg:col-start-8">
              <div class="rounded-2xl border border-[#EADCE2] bg-white p-5 space-y-3">
                <h2 class="text-[18px] font-bold text-[#520A2E]">4. Auditor Actions</h2>
                <p class="text-xs text-[#625663]">
                  Actions apply to <span class="font-semibold text-[#25212A]">{{ selectedLine()?.installmentTitle }}</span> ({{ selectedLine()?.claimLineId }}).
                </p>

                <div class="flex flex-col gap-2.5 pt-1">
                  <button
                    appButton
                    variant="outline"
                    type="button"
                    [disabled]="!canRaiseQuery()"
                    (click)="openQueryModal()"
                  >
                    <app-icon name="error" size="sm" />
                    <span>Raise Query</span>
                  </button>

                  <button
                    appButton
                    variant="outline"
                    type="button"
                    [disabled]="!canModifyLine()"
                    (click)="openPenaltyModal()"
                  >
                    <app-icon name="document" size="sm" />
                    <span>Add Penalty / Deduction</span>
                  </button>

                  <button
                    appButton
                    variant="primary"
                    type="button"
                    [disabled]="!canApproveLine()"
                    (click)="openApproveModal()"
                  >
                    <app-icon name="check" size="sm" />
                    <span>Approve for Payment</span>
                  </button>
                </div>

                @if (actionConstraintNotice(); as notice) {
                  <p class="text-[11px] text-[#7C0E44] font-medium pt-1">{{ notice }}</p>
                }
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Modal: Raise Query -->
      @if (activeModal() === 'query') {
        <app-modal
          title="Raise Query"
          [subtitle]="'Installment: ' + (selectedLine()?.installmentTitle ?? '')"
          size="md"
          (close)="activeModal.set(null)"
        >
          <div class="space-y-4">
            <app-dropdown
              label="Affected Document or Field"
              [options]="queryTargetOptions()"
              [value]="queryTargetKey()"
              (valueChange)="onQueryTargetChange($event)"
            />
            <app-form-input
              label="Correction Message"
              placeholder="Specify exact correction or document required from the TP"
              [required]="true"
              [value]="queryMessage()"
              (valueChange)="queryMessage.set($event)"
            />
          </div>
          <ng-container modalFooter>
            <button appButton variant="outline" type="button" (click)="activeModal.set(null)">Cancel</button>
            <button appButton variant="primary" type="button" (click)="confirmRaiseQuery()">Send Query</button>
          </ng-container>
        </app-modal>
      }

      <!-- Modal: Add Penalty -->
      @if (activeModal() === 'penalty') {
        <app-modal
          title="Add Penalty / Deduction"
          [subtitle]="'Installment: ' + (selectedLine()?.installmentTitle ?? '')"
          size="md"
          (close)="activeModal.set(null)"
        >
          <div class="space-y-3.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <app-dropdown
                label="Category"
                [options]="categoryOptions"
                [value]="penaltyCategory()"
                (valueChange)="onCategoryChange($event)"
              />
              <app-dropdown
                label="Mode"
                [options]="modeOptions"
                [value]="penaltyMode()"
                (valueChange)="onModeChange($event)"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <app-dropdown
                label="Calculation Base"
                [options]="baseOptions"
                [value]="penaltyBase()"
                (valueChange)="onBaseChange($event)"
              />
              <app-form-input
                [label]="penaltyMode() === 'PERCENTAGE' ? 'Percentage (%)' : 'Amount (₹)'"
                type="number"
                [required]="true"
                [value]="penaltyValue()"
                (valueChange)="penaltyValue.set($event)"
              />
            </div>

            <app-form-input
              label="Reason"
              placeholder="Enter audit finding or penalty justification"
              [required]="true"
              [value]="penaltyReason()"
              (valueChange)="penaltyReason.set($event)"
            />

            <app-form-file-upload
              label="Supporting Proof (Optional)"
              [fileDoc]="penaltyProof()"
              (fileDocChange)="penaltyProof.set($event)"
            />

            <!-- Live Deduction & Revised Net Preview -->
            <div class="rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-3.5 text-xs space-y-1">
              <p class="font-bold text-[#520A2E]">Preview Before Confirmation</p>
              <div class="flex justify-between">
                <span class="text-[#625663]">Computed Deduction:</span>
                <span class="font-bold text-rose-700">-{{ formatAmount(previewPenaltyAmount()) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-[#625663]">Revised Installment Net:</span>
                <span class="font-bold text-[#7C0E44]">{{ formatAmount(previewRevisedNet()) }}</span>
              </div>
            </div>
          </div>
          <ng-container modalFooter>
            <button appButton variant="outline" type="button" (click)="activeModal.set(null)">Cancel</button>
            <button appButton variant="primary" type="button" (click)="confirmAddPenalty()">Confirm Deduction</button>
          </ng-container>
        </app-modal>
      }

      <!-- Modal: Approve for Payment -->
      @if (activeModal() === 'approve' && selectedLine(); as line) {
        <app-modal
          title="Approve for Payment"
          [subtitle]="'Installment: ' + line.installmentTitle"
          size="md"
          (close)="activeModal.set(null)"
        >
          <div class="space-y-3 text-xs">
            <p class="text-[#25212A]">
              Confirm approval of <span class="font-semibold">{{ line.installmentTitle }}</span> for payment release.
            </p>
            <div class="rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-4 space-y-1.5">
              <div class="flex justify-between"><span>Gross Amount</span><span>{{ formatAmount(line.grossAmount) }}</span></div>
              <div class="flex justify-between"><span>Total Deductions</span><span>-{{ formatAmount(line.deductionAmount) }}</span></div>
              <div class="flex justify-between pt-1.5 border-t border-[#EADCE2] text-sm font-bold text-[#7C0E44]">
                <span>Net Amount Being Approved</span>
                <span>{{ formatAmount(line.netPayableAmount) }}</span>
              </div>
            </div>
          </div>
          <ng-container modalFooter>
            <button appButton variant="outline" type="button" (click)="activeModal.set(null)">Cancel</button>
            <button appButton variant="primary" type="button" (click)="confirmApproveLine()">Confirm Approval</button>
          </ng-container>
        </app-modal>
      }
    </app-sub-page>
  `
})
export class ClaimVerificationDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly foundation = inject(SchemePaymentFoundationService);
  private readonly docViewer = inject(DocumentViewerService);

  readonly categoryOptions = CATEGORY_OPTIONS;
  readonly modeOptions = MODE_OPTIONS;
  readonly baseOptions = BASE_OPTIONS;

  readonly claimId = signal<string>(this.route.snapshot.paramMap.get('claimId') ?? '');
  readonly claim = computed(() => this.foundation.getClaimById(this.claimId()));
  readonly policy = computed(() => {
    const c = this.claim();
    return c ? this.foundation.getPolicyById(c.policyVersionId) : undefined;
  });

  readonly lineSummary = computed(() =>
    this.claim() ? summarizeClaimLines(this.claim()!) : { summaryText: '', isMixedStatus: false }
  );

  readonly selectedLineId = signal<string>(
    this.route.snapshot.queryParamMap.get('lineId') ??
      (this.claim() ? selectInstallmentNeedingAttention(this.claim()!)?.claimLineId ?? '' : '')
  );

  readonly selectedLine = computed(() => {
    const c = this.claim();
    if (!c) return undefined;
    return c.lines.find(l => l.claimLineId === this.selectedLineId()) ?? c.lines[0];
  });

  readonly selectedRule = computed(() => {
    const line = this.selectedLine();
    const pol = this.policy();
    if (!line || !pol) return undefined;
    return pol.installmentRules.find(r => r.installmentRuleId === line.installmentRuleId);
  });

  readonly selectedLineDeductions = computed(() => {
    const c = this.claim();
    const line = this.selectedLine();
    if (!c || !line) return [];
    return c.deductions.filter(d => d.claimLineId === line.claimLineId);
  });

  readonly zeroAssessmentReason = computed<string | null>(() => {
    const line = this.selectedLine();
    if (!line) return null;
    if (line.grossAmount === 0) {
      return 'Assessed at ₹0 under eligibility rules (eligible gross amount is ₹0).';
    }
    if (line.grossAmount > 0 && line.netPayableAmount === 0) {
      return 'Reduced to ₹0 by deductions (gross claim was positive before deductions).';
    }
    return null;
  });

  readonly maxQueryCount = computed(() => this.policy()?.maxQueryCount ?? 3);
  readonly usedQueries = computed(() => this.claim()?.revisions?.length ?? 0);

  readonly canModifyLine = computed(() => {
    const c = this.claim();
    const line = this.selectedLine();
    if (!c || !line) return false;
    return c.settlement.settlementStatus !== 'SETTLED' && line.lineStatus !== 'APPROVED';
  });

  readonly canRaiseQuery = computed(() =>
    this.canModifyLine() && this.usedQueries() < this.maxQueryCount()
  );

  readonly approvalBlockReason = computed<string | null>(() => {
    const c = this.claim();
    const line = this.selectedLine();
    const rule = this.selectedRule();
    if (!c || !line) return 'No installment selected.';
    if (c.settlement.settlementStatus === 'SETTLED') return 'Claim is already settled.';
    if (line.lineStatus === 'APPROVED') return 'This installment is already approved for payment.';
    if (rule?.dependsOnPrevious) {
      const priorIncomplete = c.lines.find(l => l.sequence < line.sequence && l.lineStatus !== 'APPROVED');
      if (priorIncomplete) {
        return `Review order requires "${priorIncomplete.installmentTitle}" to be approved first.`;
      }
    }
    return null;
  });

  readonly canApproveLine = computed(() => this.approvalBlockReason() === null);

  readonly actionConstraintNotice = computed(() => {
    if (this.usedQueries() >= this.maxQueryCount()) {
      return `Resubmission/query limit (${this.maxQueryCount()}) reached for this policy.`;
    }
    return this.approvalBlockReason();
  });

  readonly activeModal = signal<'query' | 'penalty' | 'approve' | null>(null);
  readonly feedbackMessage = signal<string>('');
  readonly feedbackTone = signal<'info' | 'error'>('info');

  // Raise Query form state
  readonly queryTargetKey = signal<string>('caDetails');
  readonly queryMessage = signal<string>('');
  readonly queryTargetOptions = computed<DropdownOption[]>(() => {
    const docs = (this.claim()?.documents ?? []).map(d => ({
      value: `doc:${d.docTypeCode}`,
      label: `Document: ${d.label}`
    }));
    return [
      ...docs,
      { value: 'field:caDetails', label: 'Field: CA & UDIN Details' },
      { value: 'field:priorReleaseInfo', label: 'Field: Prior Release Info' }
    ];
  });

  // Add Penalty form state
  readonly penaltyCategory = signal<DeductionCategory>('PENALTY');
  readonly penaltyMode = signal<'FIXED' | 'PERCENTAGE'>('FIXED');
  readonly penaltyBase = signal<PenaltyCalculationBase>(
    this.policy()?.penaltyCalculationBase ?? 'GROSS_INSTALLMENT'
  );
  readonly penaltyValue = signal<string>('');
  readonly penaltyReason = signal<string>('');
  readonly penaltyProof = signal<FileDoc | null>(null);

  readonly previewPenaltyAmount = computed(() => {
    const line = this.selectedLine();
    if (!line) return 0;
    const val = Number(this.penaltyValue());
    return this.foundation.computeDeductionAmount(line, this.penaltyMode(), this.penaltyBase(), val);
  });

  readonly previewRevisedNet = computed(() => {
    const line = this.selectedLine();
    if (!line) return 0;
    return Math.max(0, line.netPayableAmount - this.previewPenaltyAmount());
  });

  selectLine(claimLineId: string): void {
    this.selectedLineId.set(claimLineId);
    this.feedbackMessage.set('');
  }

  openQueryModal(): void {
    const first = this.queryTargetOptions()[0];
    const firstOpt = typeof first === 'string' ? first : first?.value ?? 'field:caDetails';
    this.queryTargetKey.set(firstOpt);
    this.queryMessage.set('');
    this.activeModal.set('query');
  }

  onQueryTargetChange(val: unknown): void {
    if (typeof val === 'string') this.queryTargetKey.set(val);
  }

  confirmRaiseQuery(): void {
    const line = this.selectedLine();
    const c = this.claim();
    if (!c || !line) return;
    const raw = this.queryTargetKey();
    const [kind, key] = raw.startsWith('doc:')
      ? ['document' as const, raw.slice(4)]
      : ['field' as const, raw.replace(/^field:/, '')];
    const matchedOpt = this.queryTargetOptions().find(o => (typeof o === 'string' ? o : o.value) === raw);
    const label = matchedOpt ? (typeof matchedOpt === 'string' ? matchedOpt : matchedOpt.label) : key;

    const res = this.foundation.raiseAuditorQueryForLine(c.claimId, line.claimLineId, {
      targetKind: kind,
      targetKey: key,
      targetLabel: label,
      message: this.queryMessage()
    });
    if (!res.ok) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(res.error);
      return;
    }
    this.activeModal.set(null);
    this.feedbackTone.set('info');
    this.feedbackMessage.set(`Query raised on ${line.installmentTitle}.`);
  }

  openPenaltyModal(): void {
    this.penaltyCategory.set('PENALTY');
    this.penaltyMode.set('FIXED');
    this.penaltyBase.set(this.policy()?.penaltyCalculationBase ?? 'GROSS_INSTALLMENT');
    this.penaltyValue.set('');
    this.penaltyReason.set('');
    this.penaltyProof.set(null);
    this.activeModal.set('penalty');
  }

  onCategoryChange(val: unknown): void {
    if (val === 'PENALTY' || val === 'TDS' || val === 'RECOVERY' || val === 'ADJUSTMENT') {
      this.penaltyCategory.set(val);
    }
  }

  onModeChange(val: unknown): void {
    if (val === 'FIXED' || val === 'PERCENTAGE') {
      this.penaltyMode.set(val);
    }
  }

  onBaseChange(val: unknown): void {
    if (val === 'GROSS_INSTALLMENT' || val === 'ELIGIBLE_CLAIM_AMOUNT' || val === 'PER_DAY_DELAY') {
      this.penaltyBase.set(val);
    }
  }

  confirmAddPenalty(): void {
    const line = this.selectedLine();
    const c = this.claim();
    if (!c || !line) return;
    const res = this.foundation.addAuditorPenaltyForLine(c.claimId, line.claimLineId, {
      category: this.penaltyCategory(),
      mode: this.penaltyMode(),
      calculationBase: this.penaltyBase(),
      value: Number(this.penaltyValue()),
      reason: this.penaltyReason(),
      supportingProofName: this.penaltyProof()?.fileName
    });
    if (!res.ok) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(res.error);
      return;
    }
    this.activeModal.set(null);
    this.feedbackTone.set('info');
    this.feedbackMessage.set(`Deduction of ${formatInr(res.amount)} applied to ${line.installmentTitle}.`);
  }

  openApproveModal(): void {
    this.activeModal.set('approve');
  }

  confirmApproveLine(): void {
    const line = this.selectedLine();
    const c = this.claim();
    if (!c || !line) return;
    const res = this.foundation.approveLineForPayment(c.claimId, line.claimLineId);
    if (!res.ok) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(res.error);
      this.activeModal.set(null);
      return;
    }
    this.activeModal.set(null);
    this.feedbackTone.set('info');
    this.feedbackMessage.set(`${line.installmentTitle} approved for payment (${formatInr(line.netPayableAmount)}).`);
  }

  previewDoc(doc: ClaimDocumentRef): void {
    this.docViewer.openDocument(
      {
        fileName: doc.fileName,
        fileSize: 'Uploaded',
        uploadDate: doc.uploadedAt,
        fileUrl: doc.url,
        status: 'uploaded'
      },
      doc.label
    );
  }

  formatAmount(value: number): string {
    return formatInr(value);
  }

  goBack(): void {
    const saved = this.foundation.verificationQueueState();
    this.router.navigate(['/payments', 'claim-verification'], {
      queryParams: {
        ...(saved.search ? { search: saved.search } : {}),
        ...(saved.scheme ? { scheme: saved.scheme } : {}),
        ...(saved.date ? { date: saved.date } : {}),
        ...(saved.status && saved.status !== 'ALL' ? { status: saved.status } : {}),
        ...(saved.page > 1 ? { page: saved.page } : {})
      }
    });
  }
}
