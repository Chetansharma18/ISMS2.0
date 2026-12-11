import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, SectionCardComponent, StatusBadgeComponent, formatInr } from '../../../shared';
import { BatchPaymentMilestone } from '../models/scheme-payment.model';
import { MilestoneAction, formatPaymentDate, milestoneTiming } from '../utils/batch-payments.util';

const STATUS = {
  LOCKED: 'Locked',
  ELIGIBLE: 'Eligible',
  CLAIMED: 'Claimed',
  SETTLED: 'Settled',
  EXPIRED: 'Expired'
} as const;

@Component({
  selector: 'app-payment-milestone-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, SectionCardComponent, StatusBadgeComponent],
  host: { class: 'block' },
  template: `
    @let m = milestone();
    <app-section-card [title]="m.installmentTitle" [subtitle]="m.percentage + '% installment'">
      <app-status-badge actions [variant]="m.milestoneStatus === 'ELIGIBLE' ? 'info' : 'neutral'">{{ status[m.milestoneStatus] }}</app-status-badge>
      <div class="grid gap-4 text-xs sm:grid-cols-2 xl:grid-cols-3">
        <div class="space-y-1">
          <h4 class="m-0 font-semibold text-slate-900">When can I claim?</h4>
          <p class="m-0 text-slate-700">{{ timing(m) }}</p>
          <p class="m-0 text-slate-600">Original claim deadline · {{ date(m.deadlineAt) }}</p>
        </div>
        <div class="space-y-1">
          <h4 class="m-0 font-semibold text-slate-900">Which conditions are pending?</h4>
          @if (m.conditions; as conditions) {
            @if (!hasPending()) {
              <p class="m-0 text-slate-600">No pending conditions recorded.</p>
            }
            <ul class="m-0 list-none space-y-1 p-0 text-slate-700">
              @for (condition of conditions; track condition.id) {
                <li>
                  <span class="font-medium">{{ condition.label }}</span>
                  · {{ condition.status === 'MISSING_SOURCE' ? 'Source record missing' : condition.status === 'PENDING' ? 'Pending' : 'Met' }}
                  @if (condition.measurement) {
                    <span class="block text-slate-600">{{ condition.measurement }}</span>
                  }
                </li>
              }
            </ul>
          } @else {
            @for (reason of m.eligibilityReasons; track $index) {
              <p class="m-0 text-slate-700">{{ reason }}</p>
            } @empty {
              <p class="m-0 text-slate-600">Eligibility condition records missing.</p>
            }
          }
          @for (source of m.missingSources ?? []; track $index) {
            <p class="m-0 text-amber-800">Missing {{ source }}</p>
          }
        </div>
        <div class="space-y-1">
          <h4 class="m-0 font-semibold text-slate-900">Estimated amount</h4>
          <p class="m-0 text-base font-semibold tabular-nums text-slate-900">{{ estimate() }}</p>
          <p class="m-0 text-slate-600">Gross installment · {{ money(m.grossAmount) }}</p>
        </div>
      </div>
      @if (showActions()) {
        <div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 pt-3 text-xs">
          @if (action(); as next) {
            <button appButton type="button" size="sm" [variant]="next === 'View Claim' ? 'outline' : 'primary'" (click)="actionSelected.emit()">
              {{ next }}
            </button>
          } @else {
            <span class="text-slate-600">{{ unavailableReason() || 'No claim action available.' }}</span>
          }
          @if (m.ucLink; as uc) {
            <div class="flex flex-wrap items-center gap-2 text-slate-600">
              @if (uc.expired) {
                <span>UC link expired</span>
              } @else if (uc.url) {
                <a appButton variant="outline" size="sm" [href]="uc.url" target="_blank" rel="noopener">Open UC</a>
              } @else {
                <span>UC link record missing</span>
              }
              <span>UC link expiry · {{ date(uc.expiresAt) }}</span>
            </div>
          }
        </div>
      }
    </app-section-card>
  `
})
export class PaymentMilestoneCardComponent {
  readonly milestone = input.required<BatchPaymentMilestone>();
  readonly showActions = input(false);
  readonly action = input<MilestoneAction | null>(null);
  readonly unavailableReason = input('');
  readonly actionSelected = output<void>();
  protected readonly status = STATUS;
  protected readonly money = formatInr;
  protected readonly date = formatPaymentDate;
  protected readonly timing = milestoneTiming;
  protected readonly estimate = computed(() => {
    const m = this.milestone();
    const amount = m.estimatedAmount === undefined ? m.claimableAmount : m.estimatedAmount;
    return amount == null ? 'Estimate unavailable' : formatInr(amount, { fractionDigits: 2 });
  });
  protected readonly hasPending = computed(() =>
    this.milestone().conditions?.some(condition => condition.status !== 'MET') ||
    !!this.milestone().missingSources?.length
  );
}
