import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { SectionCardComponent, StatusBadgeComponent } from '../../../shared';
import { SdcRemark, SdcTimelineEvent, statusLabel } from '../api/sdc-api.models';

/** The remarks and the timeline of an SDC (oldest first, as the backend sends them). */
@Component({
  selector: 'app-sdc-timeline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, SectionCardComponent, StatusBadgeComponent],
  template: `
    @if (remarks().length) {
      <app-section-card title="Remarks">
        <ul class="space-y-2">
          @for (r of remarks(); track r.id) {
            <li class="rounded-lg border border-slate-200 p-3">
              <div class="flex items-center gap-2 text-[11px] text-slate-500">
                <span class="font-semibold text-slate-700">{{ r.byName }}</span>
                <span>{{ r.at | date: 'dd/MM/yyyy hh:mm a' }}</span>
                @if (showInternal()) {
                  <app-status-badge [variant]="r.internal ? 'neutral' : 'info'">{{ r.internal ? 'Internal' : 'Shown to company' }}</app-status-badge>
                }
              </div>
              <p class="mt-1 text-[13px] text-slate-800 whitespace-pre-line">{{ r.text }}</p>
            </li>
          }
        </ul>
      </app-section-card>
    }
    @if (timeline().length) {
      <app-section-card title="Timeline">
        <ol class="pl-5 list-decimal space-y-1 text-xs text-slate-700">
          @for (t of timeline(); track $index) {
            <li>
              {{ t.at | date: 'dd/MM/yyyy hh:mm a' }} · {{ label(t.action) }}{{ t.toStatus ? ' → ' + label(t.toStatus) : '' }} · {{ t.byName || t.by }}
              @if (t.remark) { <span class="text-slate-500"> · {{ t.remark }}</span> }
            </li>
          }
        </ol>
      </app-section-card>
    }
  `
})
export class SdcTimelineComponent {
  readonly remarks = input<SdcRemark[]>([]);
  readonly timeline = input<SdcTimelineEvent[]>([]);
  /** Department view: mark which remarks the company sees. */
  readonly showInternal = input(false);

  label(value: string | null | undefined): string {
    const v = (value ?? '').replace(/-/g, ' ');
    return statusLabel(v.charAt(0).toUpperCase() + v.slice(1));
  }
}
