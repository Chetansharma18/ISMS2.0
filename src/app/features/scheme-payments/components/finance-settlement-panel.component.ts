import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DocumentViewerService } from '../../../core/services/document-viewer.service';
import {
  ButtonComponent,
  DropdownComponent,
  DropdownOption,
  FormInputComponent,
  IconComponent,
  ModalComponent,
  StatusBadgeComponent,
  formatInr
} from '../../../shared';
import {
  ClaimDocumentRef,
  ClaimSettlementLineAllocation,
  PaymentClaimRequest
} from '../models/scheme-payment.model';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';
import { SettlementBreakdownComponent } from './settlement-breakdown.component';

const PAYMENT_MODE_OPTIONS: DropdownOption[] = [
  { value: 'PFMS', label: 'PFMS' },
  { value: 'NEFT', label: 'NEFT' },
  { value: 'RTGS', label: 'RTGS' },
  { value: 'ECS', label: 'ECS' }
];

const RECONCILE_OUTCOME_OPTIONS: DropdownOption[] = [
  { value: 'CONFIRMED', label: 'Confirmed Credited (Enter UTR)' },
  { value: 'FAILED_RETRYABLE', label: 'Failed / Reversed (Allow Safe Retry)' }
];

@Component({
  selector: 'app-finance-settlement-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ButtonComponent,
    IconComponent,
    ModalComponent,
    DropdownComponent,
    FormInputComponent,
    StatusBadgeComponent,
    SettlementBreakdownComponent
  ],
  template: `
    <div class="space-y-4">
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

      @if (view() === 'awaiting') {
        @if (awaitingClaims().length === 0) {
          <div class="rounded-2xl border border-[#EADCE2] bg-white p-8 text-center text-xs text-[#625663]">
            No approved claims are currently awaiting settlement.
          </div>
        } @else {
          <div class="space-y-3">
            @for (claim of awaitingClaims(); track claim.claimId) {
              @let sum = summaryFor(claim);
              <div
                class="rounded-2xl border p-4 bg-white space-y-3"
                [ngClass]="sum.isPendingOrUncertainTransfer ? 'border-amber-300 bg-amber-50/30' : 'border-[#EADCE2]'"
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="text-sm font-bold text-[#7C0E44]">{{ claim.claimNumber }}</span>
                      @if (sum.isPendingOrUncertainTransfer) {
                        <app-status-badge variant="warning">Pending / Uncertain Transfer</app-status-badge>
                      } @else if (sum.eligibleForAdjustmentSettlement) {
                        <app-status-badge variant="info">Covered by Deductions</app-status-badge>
                      } @else {
                        <app-status-badge variant="success">Approved for Settlement</app-status-badge>
                      }
                    </div>
                    <p class="text-xs text-[#625663] mt-0.5">
                      {{ claim.tpName }} &bull; {{ claim.schemeName }} &bull; Batch {{ claim.batchCode }}
                    </p>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    @if (sum.isPendingOrUncertainTransfer) {
                      <button appButton variant="primary" size="xs" type="button" (click)="openReconcileModal(claim)">
                        <app-icon name="refresh" size="xs" />
                        <span>Reconcile Transfer</span>
                      </button>
                    } @else if (sum.eligibleForAdjustmentSettlement) {
                      <button appButton variant="primary" size="xs" type="button" (click)="settleByAdjustment(claim)">
                        <app-icon name="check" size="xs" />
                        <span>Settle by Adjustment</span>
                      </button>
                    } @else {
                      <button
                        appButton
                        variant="primary"
                        size="xs"
                        type="button"
                        [disabled]="sum.isBlockedByDependency"
                        (click)="openTransferModal(claim)"
                      >
                        <app-icon name="check" size="xs" />
                        <span>Record Transfer</span>
                      </button>
                    }
                  </div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-3 text-xs">
                  <div>
                    <span class="text-[#625663] block">Gross</span>
                    <span class="font-bold text-[#25212A]">{{ formatAmount(sum.gross) }}</span>
                  </div>
                  <div>
                    <span class="text-[#625663] block">Previous Releases Credited</span>
                    <span class="font-semibold text-[#25212A]">{{ formatAmount(sum.previousReleasesCredited) }}</span>
                  </div>
                  <div>
                    <span class="text-[#625663] block">Penalties</span>
                    <span class="font-semibold text-rose-700">-{{ formatAmount(sum.penalties) }}</span>
                  </div>
                  <div>
                    <span class="text-[#625663] block">Approved Net</span>
                    <span class="font-bold text-[#7C0E44]">{{ formatAmount(sum.approvedNet) }}</span>
                  </div>
                  <div>
                    <span class="text-[#625663] block">Settlement Dependency</span>
                    <span class="font-medium text-[#520A2E]">{{ sum.dependencyMessage }}</span>
                  </div>
                </div>

                <div class="text-xs text-[#625663]">
                  Approved Lines:
                  <span class="font-medium text-[#25212A]">
                    @for (line of sum.approvedLines; track line.claimLineId; let last = $last) {
                      {{ line.installmentTitle }} ({{ formatAmount(line.netPayableAmount) }}){{ last ? '' : ', ' }}
                    }
                  </span>
                </div>
              </div>
            }
          </div>
        }
      } @else {
        <!-- Scheme Settlement Payment History -->
        @if (settledClaims().length === 0) {
          <div class="rounded-2xl border border-[#EADCE2] bg-white p-8 text-center text-xs text-[#625663]">
            No scheme claim settlements have been recorded yet.
          </div>
        } @else {
          <div class="space-y-3">
            @for (claim of settledClaims(); track claim.claimId) {
              <div class="rounded-2xl border border-[#EADCE2] bg-white p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div class="space-y-1">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-bold text-[#7C0E44]">
                      {{ claim.settlement.utrNumber || claim.settlement.treasuryRef || claim.claimNumber }}
                    </span>
                    <app-status-badge variant="success">
                      {{ claim.settlement.settledByAdjustment ? 'Settled by Adjustment' : 'Settled' }}
                    </app-status-badge>
                  </div>
                  <p class="text-[#625663]">
                    Claim <span class="font-semibold text-[#25212A]">{{ claim.claimNumber }}</span> &bull;
                    {{ claim.tpName }} &bull; Batch {{ claim.batchCode }} &bull;
                    {{ claim.settlement.paymentMode }} ({{ claim.settlement.settledAt | date:'mediumDate' }})
                  </p>
                </div>

                <div class="flex items-center gap-3">
                  <span class="text-sm font-bold text-[#520A2E]">
                    {{ formatAmount(claim.settlement.settledAmount ?? 0) }}
                  </span>
                  <button appButton variant="outline" size="xs" type="button" (click)="traceClaim.set(claim)">
                    <app-icon name="eye" size="xs" />
                    <span>Traceability</span>
                  </button>
                </div>
              </div>
            }
          </div>
        }
      }
    </div>

    <!-- Modal: Record Confirmed Transfer -->
    @if (transferClaim(); as claim) {
      <app-modal
        title="Record Confirmed Transfer"
        [subtitle]="'Claim ' + claim.claimNumber + ' · ' + claim.tpName"
        size="md"
        (close)="transferClaim.set(null)"
      >
        <div class="space-y-3.5 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <app-dropdown
              label="Payment Mode"
              [options]="paymentModeOptions"
              [value]="paymentMode()"
              (valueChange)="onModeChange($event)"
            />
            <app-form-input
              label="Payment Date"
              type="date"
              [required]="true"
              [value]="paymentDate()"
              (valueChange)="paymentDate.set($event)"
            />
          </div>

          <app-form-input
            label="Transaction Reference (UTR / Treasury Ref)"
            placeholder="e.g. UTR202612140001"
            [required]="true"
            [value]="transactionRef()"
            (valueChange)="transactionRef.set($event)"
          />

          <div class="space-y-1.5">
            <span class="font-bold text-[#520A2E] block">Line Allocations</span>
            @for (alloc of lineAllocations(); track alloc.claimLineId) {
              <div class="flex items-center justify-between px-3 py-2 rounded-lg border border-[#EADCE2] bg-[#FCF8FA]">
                <span>{{ alloc.installmentTitle }}</span>
                <span class="font-bold text-[#7C0E44]">{{ formatAmount(alloc.allocatedAmount) }}</span>
              </div>
            }
          </div>

          <app-form-input
            label="Finance Remarks (Optional)"
            placeholder="Add bank/treasury remarks"
            [value]="transferRemarks()"
            (valueChange)="transferRemarks.set($event)"
          />
        </div>
        <ng-container modalFooter>
          <button appButton variant="outline" type="button" (click)="transferClaim.set(null)">Cancel</button>
          <button appButton variant="primary" type="button" (click)="confirmTransfer()">Confirm Settlement</button>
        </ng-container>
      </app-modal>
    }

    <!-- Modal: Reconcile Pending / Uncertain Transfer -->
    @if (reconcileClaim(); as claim) {
      <app-modal
        title="Reconcile Pending / Uncertain Transfer"
        [subtitle]="'Claim ' + claim.claimNumber"
        size="md"
        (close)="reconcileClaim.set(null)"
      >
        <div class="space-y-3.5 text-xs">
          <app-dropdown
            label="Reconciliation Outcome"
            [options]="reconcileOutcomeOptions"
            [value]="reconcileOutcome()"
            (valueChange)="onReconcileOutcomeChange($event)"
          />
          @if (reconcileOutcome() === 'CONFIRMED') {
            <app-form-input
              label="Confirmed UTR / Transaction Reference"
              placeholder="Enter bank-confirmed UTR"
              [required]="true"
              [value]="reconcileUtr()"
              (valueChange)="reconcileUtr.set($event)"
            />
          }
          <app-form-input
            label="Reconciliation Note"
            placeholder="Record bank/PFMS verification finding before retrying or settling"
            [required]="true"
            [value]="reconcileNote()"
            (valueChange)="reconcileNote.set($event)"
          />
        </div>
        <ng-container modalFooter>
          <button appButton variant="outline" type="button" (click)="reconcileClaim.set(null)">Cancel</button>
          <button appButton variant="primary" type="button" (click)="confirmReconciliation()">Save Reconciliation</button>
        </ng-container>
      </app-modal>
    }

    <!-- Modal: End-to-End Traceability (Payment Ref -> Installment -> Auditor -> UC -> Settlement) -->
    @if (traceClaim(); as claim) {
      <app-modal
        title="Payment Traceability Record"
        [subtitle]="'Payment Ref: ' + (claim.settlement.utrNumber || claim.claimNumber)"
        size="lg"
        [scrollBody]="true"
        (close)="traceClaim.set(null)"
      >
        <div class="space-y-4 text-xs">
          <app-settlement-breakdown [claim]="claim" />

          <div class="rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-4 space-y-2">
            <h4 class="font-bold text-[#520A2E]">Auditor Decision &amp; Installment Audit Trail</h4>
            @for (line of claim.lines; track line.claimLineId) {
              <div class="flex justify-between py-1 border-b border-[#F6E7EA] last:border-0">
                <span>{{ line.installmentTitle }} ({{ line.lineStatus }})</span>
                <span class="font-semibold">{{ formatAmount(line.netPayableAmount) }}</span>
              </div>
            }
            @if (claim.auditorRemarks) {
              <p class="text-[#25212A] pt-1">Auditor Remarks: {{ claim.auditorRemarks }}</p>
            }
          </div>

          <div class="rounded-xl border border-[#EADCE2] bg-white p-4 space-y-2">
            <h4 class="font-bold text-[#520A2E]">UC &amp; Evidence Documents</h4>
            @if (claim.ucType) {
              <p>UC Classification: <span class="font-semibold">{{ claim.ucType }} UC</span></p>
            }
            @for (doc of claim.documents; track doc.documentId) {
              <div class="flex items-center justify-between py-1">
                <span>{{ doc.label }} ({{ doc.fileName }})</span>
                <button appButton variant="ghost" size="xs" type="button" (click)="previewDoc(doc)">
                  View
                </button>
              </div>
            }
          </div>
        </div>
        <ng-container modalFooter>
          <button appButton variant="outline" type="button" (click)="traceClaim.set(null)">Close</button>
        </ng-container>
      </app-modal>
    }
  `
})
export class FinanceSettlementPanelComponent {
  readonly view = input<'awaiting' | 'history'>('awaiting');
  private readonly foundation = inject(SchemePaymentFoundationService);
  private readonly docViewer = inject(DocumentViewerService);

  readonly paymentModeOptions = PAYMENT_MODE_OPTIONS;
  readonly reconcileOutcomeOptions = RECONCILE_OUTCOME_OPTIONS;

  readonly awaitingClaims = computed(() => this.foundation.getAwaitingSettlementClaims());
  readonly settledClaims = computed(() => this.foundation.getSchemeSettlementHistory());

  readonly feedbackMessage = signal<string>('');
  readonly feedbackTone = signal<'info' | 'error'>('info');

  readonly transferClaim = signal<PaymentClaimRequest | null>(null);
  readonly paymentMode = signal<'PFMS' | 'NEFT' | 'RTGS' | 'ECS'>('PFMS');
  readonly paymentDate = signal<string>(new Date().toISOString().slice(0, 10));
  readonly transactionRef = signal<string>('');
  readonly transferRemarks = signal<string>('');
  readonly lineAllocations = signal<readonly ClaimSettlementLineAllocation[]>([]);

  readonly reconcileClaim = signal<PaymentClaimRequest | null>(null);
  readonly reconcileOutcome = signal<'CONFIRMED' | 'FAILED_RETRYABLE'>('CONFIRMED');
  readonly reconcileUtr = signal<string>('');
  readonly reconcileNote = signal<string>('');

  readonly traceClaim = signal<PaymentClaimRequest | null>(null);

  summaryFor(claim: PaymentClaimRequest) {
    return this.foundation.computeClaimSettlementSummary(claim);
  }

  openTransferModal(claim: PaymentClaimRequest): void {
    const sum = this.summaryFor(claim);
    this.transferClaim.set(claim);
    this.paymentMode.set('PFMS');
    this.paymentDate.set(new Date().toISOString().slice(0, 10));
    this.transactionRef.set('');
    this.transferRemarks.set('');
    this.lineAllocations.set(
      sum.approvedLines.map(l => ({
        claimLineId: l.claimLineId,
        installmentTitle: l.installmentTitle,
        allocatedAmount: l.netPayableAmount
      }))
    );
  }

  onModeChange(val: unknown): void {
    if (val === 'PFMS' || val === 'NEFT' || val === 'RTGS' || val === 'ECS') {
      this.paymentMode.set(val);
    }
  }

  confirmTransfer(): void {
    const claim = this.transferClaim();
    if (!claim) return;
    const res = this.foundation.recordFinanceSettlement(claim.claimId, {
      paymentMode: this.paymentMode(),
      paymentDate: this.paymentDate(),
      transactionRef: this.transactionRef(),
      allocations: this.lineAllocations(),
      remarks: this.transferRemarks()
    });
    if (!res.ok) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(res.error);
      return;
    }
    this.transferClaim.set(null);
    this.feedbackTone.set('info');
    this.feedbackMessage.set(`Transfer ${res.claim.settlement.utrNumber} recorded for ${claim.claimNumber}.`);
  }

  settleByAdjustment(claim: PaymentClaimRequest): void {
    const sum = this.summaryFor(claim);
    const res = this.foundation.recordFinanceSettlement(claim.claimId, {
      paymentMode: 'ADJUSTMENT',
      paymentDate: new Date().toISOString().slice(0, 10),
      transactionRef: `ADJ-${claim.claimNumber}`,
      allocations: sum.approvedLines.map(l => ({
        claimLineId: l.claimLineId,
        installmentTitle: l.installmentTitle,
        allocatedAmount: 0,
        settledByAdjustment: true
      })),
      settledByAdjustment: true
    });
    this.feedbackTone.set(res.ok ? 'info' : 'error');
    this.feedbackMessage.set(
      res.ok ? `${claim.claimNumber} settled by adjustment.` : res.error
    );
  }

  openReconcileModal(claim: PaymentClaimRequest): void {
    this.reconcileClaim.set(claim);
    this.reconcileOutcome.set('CONFIRMED');
    this.reconcileUtr.set('');
    this.reconcileNote.set('');
  }

  onReconcileOutcomeChange(val: unknown): void {
    if (val === 'CONFIRMED' || val === 'FAILED_RETRYABLE') {
      this.reconcileOutcome.set(val);
    }
  }

  confirmReconciliation(): void {
    const claim = this.reconcileClaim();
    if (!claim) return;
    const res = this.foundation.reconcilePendingTransfer(claim.claimId, this.reconcileOutcome(), {
      transactionRef: this.reconcileUtr(),
      note: this.reconcileNote()
    });
    if (!res.ok) {
      this.feedbackTone.set('error');
      this.feedbackMessage.set(res.error);
      return;
    }
    this.reconcileClaim.set(null);
    this.feedbackTone.set('info');
    this.feedbackMessage.set(`Reconciliation saved for ${claim.claimNumber}.`);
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

  formatAmount(val: number): string {
    return formatInr(val);
  }
}
