import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonComponent, SectionCardComponent, StatusBadgeComponent } from '../../../shared';
import type { SanctionOrderDetail } from '../sanction-orders.models';
import { SANCTION_STATUS_VARIANT, changeSummary, formatCount, formatDateTime } from '../sanction-orders.util';

/**
 * Every sanction order the EOI has had (number, revision, status, who signed, released or cancelled it and why, the
 * record fingerprint), which order this one replaces, and what changed against it. The same data is in the database
 * views vw_SanctionOrderRegister and vw_SanctionOrderTargets.
 */
@Component({
  selector: 'app-sanction-eoi-history',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionCardComponent, StatusBadgeComponent, ButtonComponent],
  template: `
    @let o = order();
    <app-section-card [title]="'Sanction orders of EOI ' + o.eoiRefNo" subtitle="Every order of this EOI, oldest first. Only one can be live at a time.">
      @if (o.supersedes; as s) {
        <p class="m-0 mb-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700">
          This order (revision {{ o.revisionNo ?? '-' }}) replaces <span class="font-semibold tabular-nums">{{ s.orderNo }}</span>,
          cancelled {{ dateTime(s.cancelledAt) }}{{ s.cancelReason ? ': ' + s.cancelReason : '' }}.
        </p>
      }
      @if (o.supersededBy; as n) {
        <p class="m-0 mb-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
          Replaced by {{ n.orderNo || 'a new order (draft)' }} ({{ n.status }}).
          <button appButton variant="ghost" size="sm" (click)="open.emit(n.id)">Open it</button>
        </p>
      }
      <ol class="m-0 p-0 list-none divide-y divide-slate-100">
        @for (h of o.eoiHistory; track h.id) {
          <li class="py-2 flex items-start justify-between gap-3" [class.font-semibold]="h.isCurrent">
            <div class="min-w-0 space-y-0.5">
              <span class="block text-slate-900 tabular-nums">
                {{ h.orderNo || 'No number (not signed)' }}
                @if (h.revisionNo) { <span class="text-slate-500"> · revision {{ h.revisionNo }}</span> }
                @if (h.isCurrent) { <span class="text-slate-500"> · this order</span> }
              </span>
              <span class="block text-[11px] text-slate-500 font-normal">
                Opened {{ dateTime(h.preparedAt) }} · target {{ count(h.totalTarget) }}{{ h.templateVersion ? ' · template v' + h.templateVersion : '' }}
              </span>
              @if (h.signedAt) { <span class="block text-[11px] text-slate-600 font-normal">E-signed {{ dateTime(h.signedAt) }} by {{ h.signedByName }}</span> }
              @if (h.publishedAt) { <span class="block text-[11px] text-slate-600 font-normal">Released {{ dateTime(h.publishedAt) }}</span> }
              @if (h.cancelledAt) { <span class="block text-[11px] text-slate-600 font-normal">Cancelled {{ dateTime(h.cancelledAt) }}: {{ h.cancelReason }}</span> }
              @if (h.discardedAt) { <span class="block text-[11px] text-slate-600 font-normal">Discarded {{ dateTime(h.discardedAt) }} (draft, never issued)</span> }
              @if (h.snapshotHash) { <span class="block text-[11px] text-slate-500 font-normal tabular-nums">Record fingerprint {{ h.snapshotHash.slice(0, 16) }}…</span> }
            </div>
            <div class="flex flex-col items-end gap-1 shrink-0">
              <app-status-badge [variant]="variant[h.status]">{{ h.status }}</app-status-badge>
              @if (!h.isCurrent) {
                <button appButton variant="ghost" size="sm" (click)="open.emit(h.id)">Open</button>
              }
            </div>
          </li>
        }
      </ol>
      @if (o.changes; as c) {
        <div class="mt-3 pt-3 border-t border-slate-100 space-y-1">
          <span class="block font-semibold text-slate-800">Changes from {{ c.previousOrderNo }}</span>
          @for (line of summary(); track $index) { <span class="block text-slate-700">{{ line }}</span> }
          @if (!summary().length) { <span class="block text-slate-600">No change in the targets or the text.</span> }
        </div>
      }
    </app-section-card>
  `
})
export class SanctionEoiHistoryComponent {
  readonly order = input.required<SanctionOrderDetail>();
  readonly open = output<number>();
  protected readonly variant = SANCTION_STATUS_VARIANT;
  protected readonly summary = computed(() => {
    const c = this.order().changes;
    return c ? changeSummary(c) : [];
  });

  protected dateTime(iso: string | null): string {
    return formatDateTime(iso);
  }

  protected count(v: number): string {
    return formatCount(v);
  }
}
