import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { StatusBadgeComponent, formatInr } from '../../../shared';
import { PaymentClaimRequest } from '../models/scheme-payment.model';
import { SchemePaymentFoundationService } from '../services/scheme-payment-foundation.service';

@Component({
  selector: 'app-settlement-breakdown',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, StatusBadgeComponent],
  template: `
    <div class="rounded-2xl border border-[#EADCE2] bg-white p-4 space-y-3 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="text-sm font-bold text-[#520A2E]">Settlement &amp; Release Breakdown</h3>
          <p class="text-[11px] text-[#625663]">
            Claim {{ claim().claimNumber }} &bull; {{ summary().dependencyMessage }}
          </p>
        </div>
        <app-status-badge [variant]="statusVariant()">
          {{ statusLabel() }}
        </app-status-badge>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-[#EADCE2] bg-[#FCF8FA] p-3">
        <div>
          <span class="text-[#625663] block">Gross</span>
          <span class="font-bold text-[#25212A]">{{ formatAmount(summary().gross) }}</span>
        </div>
        <div>
          <span class="text-[#625663] block">Previous Releases Credited</span>
          <span class="font-semibold text-[#25212A]">{{ formatAmount(summary().previousReleasesCredited) }}</span>
        </div>
        <div>
          <span class="text-[#625663] block">Penalties / Deductions</span>
          <span class="font-semibold text-rose-700">-{{ formatAmount(summary().penalties) }}</span>
        </div>
        <div>
          <span class="text-[#625663] block">Approved Net</span>
          <span class="font-bold text-[#7C0E44]">{{ formatAmount(summary().approvedNet) }}</span>
        </div>
      </div>

      @if (claim().settlement.settlementStatus === 'SETTLED' || claim().settlement.reconciliationNote) {
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#EADCE2] bg-white p-3">
          <div>
            <span class="text-[#625663] block">Transaction Reference</span>
            <span class="font-semibold text-[#25212A]">{{ claim().settlement.utrNumber || claim().settlement.treasuryRef || '-' }}</span>
          </div>
          <div>
            <span class="text-[#625663] block">Payment Mode &amp; Date</span>
            <span class="font-semibold text-[#25212A]">
              {{ claim().settlement.paymentMode || '-' }}
              @if (claim().settlement.settledAt) {
                &bull; {{ claim().settlement.settledAt | date:'mediumDate' }}
              }
            </span>
          </div>
          <div>
            <span class="text-[#625663] block">Settled Amount</span>
            <span class="font-bold text-[#7C0E44]">{{ formatAmount(claim().settlement.settledAmount ?? 0) }}</span>
          </div>
        </div>
      }

      @if ((claim().settlement.lineAllocations?.length ?? 0) > 0) {
        <div class="space-y-1.5">
          <span class="text-[11px] font-bold uppercase tracking-wider text-[#625663]">Line Allocations</span>
          <div class="space-y-1">
            @for (alloc of claim().settlement.lineAllocations!; track alloc.claimLineId) {
              <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#FCF8FA] border border-[#F6E7EA]">
                <span class="font-medium text-[#25212A]">
                  {{ alloc.installmentTitle }}
                  @if (alloc.settledByAdjustment) {
                    <span class="ml-1.5 text-[10px] font-semibold text-[#7C0E44]">(Settled by Adjustment)</span>
                  }
                </span>
                <span class="font-bold text-[#7C0E44]">{{ formatAmount(alloc.allocatedAmount) }}</span>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `
})
export class SettlementBreakdownComponent {
  readonly claim = input.required<PaymentClaimRequest>();
  private readonly foundation = inject(SchemePaymentFoundationService);

  readonly summary = computed(() => this.foundation.computeClaimSettlementSummary(this.claim()));

  statusLabel(): string {
    const s = this.claim().settlement;
    if (s.settledByAdjustment) return 'Settled by Adjustment';
    if (s.reconciliationRequired || s.settlementStatus === 'PROCESSING' || s.settlementStatus === 'QUEUED') {
      return 'Pending Reconciliation';
    }
    return s.settlementStatus;
  }

  statusVariant(): 'success' | 'warning' | 'danger' | 'info' {
    const s = this.claim().settlement;
    if (s.settlementStatus === 'SETTLED') return 'success';
    if (s.reconciliationRequired || s.settlementStatus === 'PROCESSING' || s.settlementStatus === 'QUEUED') {
      return 'warning';
    }
    if (s.settlementStatus === 'FAILED') return 'danger';
    return 'info';
  }

  formatAmount(val: number): string {
    return formatInr(val);
  }
}
